/* Results report parser (js/report-desk.js). Run: node tests/report-desk.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const R = require('../js/report-desk.js');
const data = fs.readFileSync(path.join(__dirname, 'fixtures', 'results-sample.csv'), 'utf8');
const rows = R.parse(data), all = R.summary(rows), meta = R.summary(rows, 'Meta');
assert.equal(rows.length, 3);
assert.equal(all.t.impressions, 24500); assert.equal(all.t.spend, 13750); assert.equal(all.t.conversion, 32);
assert.equal(meta.count, 2); assert.equal(meta.t.conversion, 26);
assert.deepEqual(R.channels(rows), ['Meta', 'TikTok']);
const h = R.headers.join(',');
assert.throws(() => R.parse(h + '\n2026-12-01,A,Meta,2,100,11,12,1'), /funnel/);          // landing views > clicks
assert.throws(() => R.parse(h + '\n2026-02-30,A,Meta,2,100,11,10,1'), /date/);            // not a real date
assert.throws(() => R.parse(h + '\n2026-12-01,A,Meta,-2,100,11,10,1'), /spend/);          // negative spend
assert.throws(() => R.parse(data.trim() + '\n' + data.trim().split('\n')[1]), /earlier row/); // duplicate row
assert.throws(() => R.parse('date,asset\n2026-12-01,A'), /headers/);
assert.equal(R.parse(h + '\n2026-12-01,"A, B",Meta,2,100,11,10,1')[0].asset, 'A, B');
// placement: optional ninth column, paid / organic / empty
const pl = R.placements(rows);
assert.equal(pl.paid.spend, 10470); assert.equal(pl.organic.impressions, 6200); assert.equal(pl.unknown.impressions, 0);
assert.equal(R.parse(h + '\n2026-12-01,A,Meta,2,100,11,10,1')[0].placement, '');            // eight columns still accepted
assert.equal(R.placements(R.parse(h + ',placement\n2026-12-01,A,Meta,2,100,11,10,1,')).unknown.impressions, 100);
assert.throws(() => R.parse(h + ',placement\n2026-12-01,A,Meta,2,100,11,10,1,boosted'), /placement/);
console.log('Report parser: totals, channel filter, and invalid-data guardrails passed.');
