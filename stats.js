// Participant-weighted summaries and paired differences. No DOM or network access.
(() => {
  'use strict';

  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const flags = new Map([
    ['1', true], ['true', true], ['yes', true], ['是', true],
    ['0', false], ['false', false], ['no', false], ['否', false],
  ]);

  function number(value, location) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const text = value.trim();
      if (decimal.test(text)) {
        const n = Number(text);
        // A nonzero significand that underflows (e.g. 1e-999) is not a zero trial.
        if (Number.isFinite(n) && !(n === 0 && /^[+-]?[0.]*[1-9]/.test(text))) return n;
      }
    }
    throw new Error(`${location} requires a finite decimal number within the supported range.`);
  }

  // With t = sqrt(df) tan(a), the central t probability is the integral of
  // cos(u)^(df-1) from 0 to a divided by the same integral up to pi/2.
  function cosIntegral(power, angle) {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    let integral = power % 2 ? s : angle;
    let term = power % 2 ? s * c * c : s * c;
    for (let k = power % 2 + 2; k <= power; k += 2) {
      integral = ((k - 1) * integral + term) / k;
      term *= c * c;
    }
    return integral;
  }

  const criticalValues = new Map();
  function critical95(df) {
    // Cornish–Fisher expansion of t(.975) through order df^-3 for large n.
    if (df >= 1024) {
      const z = 1.959963984540054;
      const a = (z ** 3 + z) / 4;
      const b = (5 * z ** 5 + 16 * z ** 3 + 3 * z) / 96;
      const c = (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / 384;
      return z + (a + (b + c / df) / df) / df;
    }
    if (!criticalValues.has(df)) {
      const target = 0.95 * cosIntegral(df - 1, Math.PI / 2);
      let left = 0;
      let right = Math.PI / 2;
      for (let i = 0; i < 54; i++) {
        const mid = (left + right) / 2;
        if (cosIntegral(df - 1, mid) < target) left = mid;
        else right = mid;
      }
      criticalValues.set(df, Math.sqrt(df) * Math.tan((left + right) / 2));
    }
    return criticalValues.get(df);
  }

  // Neumaier compensated summation, also used for uneven trial counts.
  function accumulate(state, value) {
    const total = state.sum + value;
    state.correction += Math.abs(state.sum) >= Math.abs(value)
      ? (state.sum - total) + value
      : (value - total) + state.sum;
    state.sum = total;
    state.n++;
  }

  function average(state) {
    const result = (state.sum + state.correction) / state.n;
    if (!Number.isFinite(result)) throw new Error('These values are too large to compute a reliable mean. Change the units.');
    return result;
  }

  function describe(values) {
    if (!values || typeof values === 'string' || typeof values[Symbol.iterator] !== 'function') {
      throw new Error('Provide a sequence of numbers.');
    }
    const state = { n: 0, sum: 0, correction: 0 };
    const data = [];
    for (const value of values) {
      const v = number(value, `Observation ${state.n + 1}`);
      accumulate(state, v);
      data.push(v);
    }
    const { n } = state;
    const mean = n ? average(state) : null;
    if (n < 2) return { n, mean, sd: null, se: null, lo: null, hi: null };
    let norm = 0;
    for (const v of data) norm = Math.hypot(norm, v - mean);
    const sd = norm / Math.sqrt(n - 1);
    const se = sd / Math.sqrt(n);
    const margin = critical95(n - 1) * se;
    const lo = mean - margin;
    const hi = mean + margin;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      throw new Error('These values are too large to compute a reliable interval. Change the units.');
    }
    return { n, mean, sd, se, lo, hi };
  }

  function makeCell(x, group, points, trials) {
    return { x, group, ...describe(points.map(p => p.value)), points, trials };
  }

  function field(row, name, line) {
    if (!Object.prototype.hasOwnProperty.call(row, name)) {
      throw new Error(`Row ${line} is missing the column “${name}”.`);
    }
    const value = row[name];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Row ${line} requires a nonempty value in “${name}”.`);
    }
    return value.trim();
  }

  function summarize(rows, config) {
    const { id, x, y, group, item, valid, filter, level, binary = false } = config || {};
    if (![id, x, y].every(key => typeof key === 'string' && key.trim())) {
      throw new Error('Select the participant ID, condition, and outcome columns.');
    }
    if (filter && !(typeof level === 'string' && level.trim())) {
      throw new Error('Select the value to keep in the filter column.');
    }
    if (typeof binary !== 'boolean') throw new Error('The binary setting must be a boolean.');
    if (!Array.isArray(rows) || !rows.length) throw new Error('There are no data rows to analyze.');

    // Nested maps preserve all literal labels, even delimiters and "__proto__".
    const groups = new Map();
    const ordered = [];
    const participants = new Set();
    const conditions = new Set();
    let used = 0;
    let excluded = 0;
    let filtered = 0;
    let duplicates = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const line = i + 2; // include header
      if (!row || typeof row !== 'object') throw new Error(`Row ${line} has no data.`);
      if (filter && field(row, filter, line) !== level.trim()) {
        filtered++;
        continue;
      }
      if (valid) {
        const keep = flags.get(field(row, valid, line).toLowerCase());
        if (keep === undefined) {
          throw new Error(`Row ${line} requires 1/0, true/false, yes/no, or 是/否 in “${valid}”.`);
        }
        if (!keep) {
          excluded++;
          continue;
        }
      }
      const person = field(row, id, line);
      const condition = field(row, x, line);
      const label = group ? field(row, group, line) : '';
      const value = number(field(row, y, line), `Row ${line}, column “${y}”,`);
      if (binary && value !== 0 && value !== 1) {
        throw new Error(`Row ${line} requires 0 or 1 for the binary response in “${y}”.`);
      }
      if (!groups.has(label)) groups.set(label, { ids: new Set(), cells: new Map() });
      const stratum = groups.get(label);
      stratum.ids.add(person);
      participants.add(person);
      conditions.add(condition);
      if (!stratum.cells.has(condition)) {
        const cell = { x: condition, group: label, people: new Map(), trials: 0 };
        stratum.cells.set(condition, cell);
        ordered.push(cell);
      }
      const cell = stratum.cells.get(condition);
      if (!cell.people.has(person)) {
        cell.people.set(person, { n: 0, sum: 0, correction: 0, items: item ? new Set() : null });
      }
      const state = cell.people.get(person);
      if (item) {
        const key = field(row, item, line);
        if (state.items.has(key)) duplicates++;
        state.items.add(key);
      }
      accumulate(state, value);
      cell.trials++;
      used++;
    }
    if (!used) throw new Error(`No trials remain for analysis. Rows filtered out: ${filtered}. Invalid trials excluded: ${excluded}.`);

    let minTrials = Infinity;
    let maxTrials = 0;
    let missing = 0;
    let missingCells = 0;
    let singletons = 0;
    for (const stratum of groups.values()) {
      missingCells += conditions.size - stratum.cells.size;
    }
    const cells = ordered.map(cell => {
      const points = [];
      missing += groups.get(cell.group).ids.size - cell.people.size;
      for (const [id, state] of cell.people) {
        minTrials = Math.min(minTrials, state.n);
        maxTrials = Math.max(maxTrials, state.n);
        points.push({ id, value: average(state) });
      }
      if (points.length === 1) singletons++;
      return makeCell(cell.x, cell.group, points, cell.trials);
    });
    const warnings = [];
    if (duplicates) warnings.push(`Duplicate item IDs within participant, group, and condition: ${duplicates}. These trials were retained. Check the original records.`);
    if (minTrials !== maxTrials) warnings.push(`Trial counts per participant vary across cells (${minTrials}–${maxTrials}). Each participant has equal weight.`);
    if (new Set(cells.map(c => c.n)).size > 1) warnings.push('Participant counts differ across groups or conditions.');
    if (missingCells) warnings.push(`Group and condition combinations with no valid trials: ${missingCells}.`);
    if (missing && config.design !== 'between') {
      warnings.push(`Missing participant and condition combinations within groups: ${missing}. Check the pairs for a within-subjects design.`);
    }
    if (singletons) warnings.push(`Cells with only one participant: ${singletons}. SD, SE, and confidence intervals are unavailable for these cells.`);
    return { cells, used, excluded, filtered, participants: participants.size, warnings };
  }

  function contrasts(cells) {
    if (!Array.isArray(cells) || !cells.length) throw new Error('There are no conditions to pair.');
    const groups = new Map();
    for (const cell of cells) {
      if (!groups.has(cell.group)) groups.set(cell.group, []);
      groups.get(cell.group).push(cell);
    }
    const result = [];
    for (const [group, entries] of groups) {
      const label = group ? `Group “${group}”` : 'This dataset';
      if (entries.length !== 2 || entries[0].x === entries[1].x) {
        throw new Error(`${label} requires exactly two distinct conditions for paired differences.`);
      }
      const [a, b] = entries;
      const other = new Map();
      for (const { id, value } of b.points) other.set(id, number(value, 'Each paired observation'));
      const points = [];
      if (other.size === b.points.length) {
        for (const { id, value } of a.points) {
          if (!other.has(id)) break;
          points.push({ id, value: other.get(id) - number(value, 'Each paired observation') });
          other.delete(id);
        }
      }
      if (!points.length || points.length !== a.points.length || other.size) {
        throw new Error(`${label} has incomplete pairs or duplicate IDs for “${a.x}” and “${b.x}”. Check that each participant has valid data in both conditions.`);
      }
      result.push(makeCell(`${b.x} − ${a.x}`, group, points, a.trials + b.trials));
    }
    return result;
  }

  globalThis.PsyStats = { summarize, contrasts, describe };
})();
