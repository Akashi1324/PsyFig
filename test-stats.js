// Run with `node --test test-stats.js`. Only synthetic observations are used.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./stats.js');
const { summarize, contrasts, describe } = globalThis.PsyStats;

const config = { id: 'id', x: 'x', y: 'y' };
const row = (id, x, y, group = 'G') => ({ id, x, y: String(y), group });
function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < tolerance,
    `Expected ${expected} ± ${tolerance}, got ${actual}`);
}

test('sample SD, SE, CI and estimates unavailable at n < 2', () => {
  const empty = { n: 0, mean: null, sd: null, se: null, lo: null, hi: null };
  assert.deepEqual(describe([]), empty);
  assert.deepEqual(describe([4]), { ...empty, n: 1, mean: 4 });
  assert.deepEqual(describe(['2', '2']), { n: 2, mean: 2, sd: 0, se: 0, lo: 2, hi: 2 });
  const result = describe([1, 2, 3, 4, 5]);
  assert.equal(result.mean, 3);
  near(result.sd, Math.sqrt(2.5));
  near(result.se, Math.SQRT1_2);
  near(result.lo, 3 - 2.77644510519779 * Math.SQRT1_2);
  near(result.hi, 3 + 2.77644510519779 * Math.SQRT1_2);
  near(describe([1e16, 1, -1e16]).mean, 1 / 3);
});

test('Student t critical values give 95% central mass across degrees of freedom', () => {
  function critical(df) {
    const data = new Float64Array(df + 1);
    data[0] = 1;
    const s = describe(data);
    return (s.hi - s.mean) / s.se;
  }
  near(critical(1), Math.tan(0.95 * Math.PI / 2));
  near(critical(2), 0.95 * Math.sqrt(2 / (1 - 0.95 ** 2)));
  // Independent numerical check using Simpson's rule in the original t scale.
  for (const df of [9, 10, 50, 99, 500, 1023, 1024, 1025, 5000, 99999]) {
    const kernel = t => Math.exp(-0.5 * (df + 1) * Math.log1p(t * t / df));
    function integrate(end) {
      const steps = 32768;
      const h = end / steps;
      let sum = kernel(0) + kernel(end);
      for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * kernel(i * h);
      return sum * h / 3;
    }
    near(integrate(critical(df)) / integrate(128), 0.95, 1e-11);
  }
});

test('binary data use equal participant weights, untruncated CIs and explicit duplicate counts', () => {
  const rows = [
    { ...row('01', 'A', 0), item: 'stim1' },
    { ...row('01', 'A', 0), item: 'stim1' },
    { ...row('01', 'A', 0), item: 'stim2' },
    { ...row('1', 'A', 1), item: 'stim1' },
    { ...row('1', 'B', 0), item: 'stim1' },
    { ...row('01', 'B', 1), item: 'stim1' },
  ];
  const s = summarize(rows, { ...config, item: 'item', binary: true });
  assert.equal(s.participants, 2);
  assert.equal(s.used, 6);
  assert.match(s.warnings.join(' '), /Duplicate item IDs.*: 1\./);
  assert.match(s.warnings.join(' '), /Trial counts per participant vary/);
  const a = s.cells[0];
  assert.equal(a.trials, 4);
  assert.equal(a.n, 2);
  assert.equal(a.group, '');
  assert.equal(a.mean, 0.5);
  assert.deepEqual(a.points, [{ id: '01', value: 0 }, { id: '1', value: 1 }]);
  near(a.lo, 0.5 - 12.7062047361747 * 0.5);
  near(a.hi, 0.5 + 12.7062047361747 * 0.5);
  const [d] = contrasts(s.cells);
  assert.equal(d.x, 'B − A');
  assert.equal(d.trials, 6);
  assert.deepEqual(d.points, [{ id: '01', value: 1 }, { id: '1', value: -1 }]);
  near(d.sd, Math.SQRT2);
  near(d.lo, -12.7062047361747);
  near(d.hi, 12.7062047361747);
});

test('filtering precedes validity and measurement checks, all row counts are disjoint', () => {
  const keep = ['1', 'TrUe', '是', 'yes'];
  const drop = ['0', 'FALSE', '否', 'no'];
  const rows = [
    { category: 'skip', valid: '?' },
    ...drop.map(valid => ({ category: 'A', valid })),
    ...keep.map((valid, i) => ({ ...row(String(i), 'X', '+1.5e2'), category: 'A', valid })),
  ];
  const c = { ...config, filter: 'category', level: 'A', valid: 'valid' };
  const s = summarize(rows, c);
  assert.deepEqual([s.used, s.excluded, s.filtered], [4, 4, 1]);
  assert.equal(s.cells[0].mean, 150);
  assert.deepEqual(s.warnings, []);
  assert.throws(() => summarize(rows, { ...c, level: 'absent' }), /No trials remain/);
  assert.throws(() => summarize(rows, { ...c, level: '' }), /Select the value to keep/);
  assert.throws(() => summarize(rows, { ...c, level: 'skip' }), /Row 2.*true/);
});

test('invalid values, missing fields and invalid settings never become zeros', () => {
  const base = row('p', 'X', 1);
  for (const bad of ['', ' ', null, undefined, '1x', '1,000', '0x10', 'NaN', 'Infinity', '1e309', '1e-999']) {
    assert.throws(() => summarize([{ ...base, y: bad }], config), /Row 2.*“y”/);
    assert.throws(() => describe([bad]), /number/);
  }
  assert.throws(() => describe(null), /number/);
  assert.throws(() => summarize([], config), /no data rows/);
  assert.throws(() => summarize([base], { ...config, x: '' }), /Select the participant ID/);
  assert.throws(() => summarize([base], { ...config, binary: 'false' }), /boolean/);
  assert.throws(() => summarize([{ ...base, y: '.5' }], { ...config, binary: true }), /0 or 1/);
  for (const key of ['group', 'item', 'valid', 'id', 'x']) {
    assert.throws(() => summarize([{ ...base, [key]: ' ' }], { ...config, [key]: key }), /nonempty/);
  }
  assert.throws(() => summarize([base], { ...config, y: 'toString' }), /missing/);
});

test('arbitrary labels do not collide and group comparisons follow first appearance', () => {
  const rows = [
    row('__proto__', 'b|c', 5, 'a'),
    row('constructor', 'c', 7, 'a|b'),
    row('constructor', 'b|c', 3, 'a|b'),
    row('__proto__', 'c', 9, 'a'),
  ];
  const s = summarize(rows, { ...config, group: 'group' });
  assert.equal(s.cells.length, 4);
  assert.deepEqual(s.cells.map(c => c.mean), [5, 7, 3, 9]);
  assert.match(s.warnings.join(' '), /only one participant/);
  const diff = contrasts(s.cells);
  assert.deepEqual(diff.map(c => [c.group, c.x, c.mean, c.lo]), [
    ['a', 'c − b|c', 4, null], ['a|b', 'b|c − c', -4, null],
  ]);
});

test('paired inference uses participant differences with their own sampling error', () => {
  const rows = [
    row('1', 'A', 10), row('2', 'A', 25), row('3', 'A', 75),
    row('3', 'B', 85), row('2', 'B', 35), row('1', 'B', 20),
  ];
  const s = summarize(rows, config);
  const [diff] = contrasts(s.cells);
  assert.deepEqual([diff.n, diff.mean, diff.sd, diff.se, diff.lo, diff.hi], [3, 10, 0, 0, 10, 10]);
  assert.equal(contrasts([...s.cells].reverse())[0].mean, -10);
});

test('incomplete, duplicate and invalid pairs fail explicitly, even at equal sample sizes', () => {
  const rows = [row('1', 'A', 1), row('2', 'A', 2), row('2', 'B', 1), row('3', 'B', 2)];
  const s = summarize(rows, config);
  assert.match(s.warnings.join(' '), /Missing participant/);
  assert.deepEqual(summarize(rows, { ...config, design: 'between' }).warnings, []);
  assert.throws(() => contrasts(s.cells), /incomplete pairs/);
  assert.throws(() => contrasts(s.cells.slice(0, 1)), /exactly two/);
  assert.throws(() => contrasts([...s.cells, s.cells[0]]), /exactly two/);
  const [a, b] = s.cells;
  assert.throws(() => contrasts([a, { ...b, points: [a.points[0], a.points[0]] }]), /duplicate IDs/);
  assert.throws(() => contrasts([a, { ...b, points: [{ id: '1', value: null }] }]), /number/);
  const missing = summarize([...rows, row('3', 'B', 2, 'H')], { ...config, group: 'group' });
  assert.match(missing.warnings.join(' '), /no valid trials/);
  assert.match(missing.warnings.join(' '), /Participant counts differ/);
});

test('100,000 synthetic trials aggregate without spread-argument limits', () => {
  const rows = Array.from({ length: 100000 }, (_, i) =>
    row(String(i % 25000), i < 50000 ? 'A' : 'B', i % 20));
  const s = summarize(rows, config);
  assert.deepEqual([s.participants, s.used], [25000, 100000]);
  near(s.cells[0].mean, 9.5);
  assert.equal(contrasts(s.cells)[0].mean, 0);
});

test('non-mean binary summaries and invalid interval methods fail before interpretation', () => {
  const data = [row('01', 'A', 0), row('02', 'A', 1)];
  for (const invalid of [{aggregateY:'unknown'}, {ciMethod:'unknown'}, {aggregateY:'median'}, {minY:'0'}]) {
    assert.throws(() => summarize(data, {...config, binary:true, ...invalid}));
  }
  assert.throws(() => describe([.5, 1], 'wilson'), /Wilson/);
  assert.throws(() => contrasts(summarize(data,config).cells, 'wilson'), /Wilson/);
});

test('two-person bootstrap limits match the observed range and leave t estimates unchanged', () => {
  const values = [1,10];
  const summary = describe(values, 'bootstrap');
  assert.deepEqual([summary.lo,summary.hi], [1,10]);
  const standard = describe(values);
  assert.ok(standard.lo < 1 && standard.hi > 10);
  for(const key of ['n','mean','sd','se'])assert.equal(summary[key],standard[key]);
  assert.deepEqual(values,[1,10]);
});
