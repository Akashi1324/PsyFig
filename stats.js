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

  // Resample whole participants or their paired differences. The seed resets
  // per interval so that changing labels, languages or cell order has no effect.
  const bootstrapReps = n => n <= 1000 ? 2000 : n <= 10000 ? 1000 : 500;
  const bootstrapCache = [];
  function bootstrap(data) {
    const n = data.length;
    if (data.every(v => v === data[0])) return [data[0], data[0]];
    const previous = bootstrapCache.find(entry => entry.values.length === n &&
      entry.values.every((v,i) => v === data[i]));
    if (previous) return previous.bounds;
    const reps = bootstrapReps(n);
    const estimates = new Float64Array(reps);
    let seed = 0x6d2b79f5;
    for (let b = 0; b < reps; b++) {
      const state = { n: 0, sum: 0, correction: 0 };
      for (let i = 0; i < n; i++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        accumulate(state, data[Math.floor((seed >>> 0) * n / 4294967296)]);
      }
      estimates[b] = average(state);
    }
    estimates.sort();
    const percentile = probability => {
      const at = (reps - 1) * probability;
      const i = Math.floor(at);
      return estimates[i] + (at - i) * (estimates[i+1] - estimates[i]);
    };
    const bounds = [percentile(.025), percentile(.975)];
    // Retain only a bounded number of anonymous summaries for redraws.
    bootstrapCache.push({values:data,bounds});
    let size = bootstrapCache.reduce((sum,entry) => sum + entry.values.length, 0);
    while (size > 100000 || bootstrapCache.length > 180) size -= bootstrapCache.shift().values.length;
    return bounds;
  }

  function wilson(p, n) {
    const z = 1.959963984540054;
    const z2 = z * z;
    const center = (n * p + z2 / 2) / (n + z2);
    const margin = z * Math.sqrt(n * p * (1-p) + z2 / 4) / (n + z2);
    return [p === 0 ? 0 : center - margin, p === 1 ? 1 : center + margin];
  }

  function intervalWarnings(cells, min = 0, max = 1) {
    const warnings = [];
    if (cells.some(s => s.lo != null && (s.lo < min || s.hi > max))) {
      const range = min === 0 && max === 1 ? '[0, 1]' : '[' + (100 * min) + ', ' + (100 * max) + '] percentage points';
      warnings.push('At least one interval extends beyond ' + range + '. The bounds are shown without clipping.');
    }
    if (cells.some(s => s.lo != null && s.lo === s.hi)) {
      warnings.push('A zero-width interval does not imply certainty. Check the number of participants and variation in their responses.');
    }
    return warnings;
  }

  function describe(values, ciMethod = 't') {
    if (!['t','bootstrap','wilson'].includes(ciMethod)) throw new Error('Choose a valid interval method.');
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
    if (ciMethod === 'wilson' && data.some(v => v !== 0 && v !== 1))
      throw new Error('Wilson intervals require independent binary observations.');
    if (n < 2) {
      const [lo,hi] = n && ciMethod === 'wilson' ? wilson(mean,n) : [null,null];
      return { n, mean, sd: null, se: null, lo, hi };
    }
    let norm = 0;
    for (const v of data) norm = Math.hypot(norm, v - mean);
    const sd = norm / Math.sqrt(n - 1);
    const se = sd / Math.sqrt(n);
    let lo, hi;
    if (ciMethod === 'wilson') [lo,hi] = wilson(mean,n);
    else if (ciMethod === 'bootstrap') [lo,hi] = bootstrap(data);
    else {
      const margin = critical95(n - 1) * se;
      lo = mean - margin;
      hi = mean + margin;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      throw new Error('These values are too large to compute a reliable interval. Change the units.');
    }
    return { n, mean, sd, se, lo, hi };
  }

  function makeCell(x, group, points, trials, ciMethod) {
    return { x, group, ...describe(points.map(p => p.value), ciMethod), points, trials };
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

  function participantValue(state, method) {
    if (method === 'mean') return average(state);
    if (method === 'geometric') {
      const value = Math.exp(average(state));
      if (!Number.isFinite(value) || value === 0)
        throw new Error('The geometric mean is outside the numeric range.');
      return value;
    }
    const sorted = state.values.sort((a,b) => a-b);
    const mid = Math.floor(sorted.length / 2);
    if (method === 'median') {
      if (sorted.length % 2) return sorted[mid];
      const a = sorted[mid-1], b = sorted[mid];
      return Number.isFinite(a+b) ? (a+b)/2 : a/2+b/2;
    }
    const trim = Math.floor(sorted.length / 10);
    const retained = { n: 0, sum: 0, correction: 0 };
    for (let i = trim; i < sorted.length - trim; i++) accumulate(retained, sorted[i]);
    return average(retained);
  }

  function summarize(rows, config, checkIntervals = true) {
    const { id, x, y, group, item, valid, filter, level, binary = false } = config || {};
    if (![id, x, y].every(key => typeof key === 'string' && key.trim())) {
      throw new Error('Select the participant ID, condition, and outcome columns.');
    }
    if (filter && !(typeof level === 'string' && level.trim())) {
      throw new Error('Select the value to keep in the filter column.');
    }
    if (typeof binary !== 'boolean') throw new Error('The binary setting must be a boolean.');
    if (!Array.isArray(rows) || !rows.length) throw new Error('There are no data rows to analyze.');

    const { aggregateY = 'mean', ciMethod = 't', minY = '', maxY = '' } = config;
    if (!['mean','median','trimmed','geometric'].includes(aggregateY))
      throw new Error('Choose a valid within-participant summary.');
    if (binary && (aggregateY !== 'mean' || minY !== '' || maxY !== ''))
      throw new Error('Binary responses require means and no outcome range filter.');
    if (ciMethod === 'wilson' && !binary)
      throw new Error('Wilson intervals require binary responses.');
    const lower = minY === '' ? -Infinity : number(minY, 'The minimum outcome');
    const upper = maxY === '' ? Infinity : number(maxY, 'The maximum outcome');
    if (lower > upper) throw new Error('The minimum outcome exceeds the maximum.');
    let belowMin = 0, aboveMax = 0;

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
      if (value < lower) { belowMin++; excluded++; continue; }
      if (value > upper) { aboveMax++; excluded++; continue; }
      if (aggregateY === 'geometric' && value <= 0)
        throw new Error(`Row ${line} has a nonpositive value. A geometric mean requires positive observations.`);
      if (ciMethod === 'wilson' && participants.has(person))
        throw new Error('Wilson intervals require a single independent binary observation per participant across all conditions. Use t or bootstrap intervals for repeated trials.');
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
        cell.people.set(person, { n: 0, sum: 0, correction: 0, items: item ? new Set() : null,
          values: aggregateY === 'median' || aggregateY === 'trimmed' ? [] : null });
      }
      const state = cell.people.get(person);
      if (item) {
        const key = field(row, item, line);
        if (state.items.has(key)) duplicates++;
        state.items.add(key);
      }
      if (state.values) {
        state.values.push(value);
        state.n++;
      } else accumulate(state, aggregateY === 'geometric' ? Math.log(value) : value);
      cell.trials++;
      used++;
    }
    const outOfRange = belowMin + aboveMax;
    if (!used) throw new Error(`No trials remain for analysis. The filter removed ${filtered} rows, ${excluded - outOfRange} were invalid, and ${outOfRange} were out of range.`);
    if (ciMethod === 'bootstrap' && ordered.length > 180)
      throw new Error('Filter the data to at most 180 cells for bootstrap intervals.');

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
        points.push({ id, value: participantValue(state, aggregateY) });
      }
      if (points.length === 1) singletons++;
      return makeCell(cell.x, cell.group, points, cell.trials, ciMethod);
    });
    const warnings = [];
    if (duplicates) warnings.push(`Duplicate item IDs within participant, group, and condition: ${duplicates}. These trials were retained. Check the original records.`);
    if (minTrials !== maxTrials) warnings.push(`Trial counts per participant vary across cells (${minTrials}–${maxTrials}). Each participant has equal weight.`);
    if (new Set(cells.map(c => c.n)).size > 1) warnings.push('Participant counts differ across groups or conditions.');
    if (missingCells) warnings.push(`Group and condition combinations with no valid trials: ${missingCells}.`);
    if (missing && config.design !== 'between') {
      warnings.push(`Missing participant and condition combinations within groups: ${missing}. Check the pairs for a within-subjects design.`);
    }
    if (singletons && ciMethod === 'wilson')
      warnings.push('For n = 1, Wilson bounds are available but SD and SE are undefined.');
    else if (singletons) warnings.push(`Cells with only one participant: ${singletons}. SD, SE, and confidence intervals are unavailable for these cells.`);
    if (outOfRange) warnings.push(`Outcome limits excluded ${belowMin} rows below the minimum and ${aboveMax} above the maximum.`);
    if (aggregateY === 'trimmed' && minTrials < 10)
      warnings.push('Fewer than 10 trials remain for some participants in a cell. No values are trimmed in those cases.');
    if (binary && checkIntervals) warnings.push(...intervalWarnings(cells));
    return { cells, used, excluded, filtered, outOfRange, belowMin, aboveMax, aggregateY, ciMethod,
      participants: participants.size, warnings };
  }

  function contrasts(cells, ciMethod = 't') {
    if (ciMethod === 'wilson') throw new Error('Wilson intervals do not apply to paired differences.');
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
      result.push(makeCell(`${b.x} − ${a.x}`, group, points, a.trials + b.trials, ciMethod));
    }
    return result;
  }

  globalThis.PsyStats = { summarize, contrasts, describe, bootstrapReps, intervalWarnings };
})();
