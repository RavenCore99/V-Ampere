// Recompute the reference values without a browser or any user profile data.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const rows = readFileSync(new URL('../docs/lighting/samples.csv', import.meta.url), 'utf8')
  .trim().split('\n').slice(1).map(line => line.split(',').map(Number));
assert.equal(rows.length, 12);
rows.forEach((row, i) => {
  assert.equal(row.length, 8);
  assert(!i || row[0] > rows[i - 1][0]);
  assert(row.slice(2).every(y => y >= 0 && y <= 255));
});
const averages = rows[0].slice(2).map((_, i) =>
  Number((rows.reduce((sum, row) => sum + row[i + 2], 0) / rows.length).toFixed(2)));
const [width, height] = [456, 256]; // inferred SDR buffer, validated against observed canvas
const edge = 2, spread = 174.8, blur = 2.5;
const rings = Math.round(spread / edge);
const step = width * edge / 200;
const sigma = blur * height / 512 * 1.275;
const pad = Math.ceil(2.64 * sigma);
const canvas = [width, height].map(size => Math.floor((size + 2 * (step * rings + pad)) / 2));
assert.deepEqual(canvas, [629, 529]);
console.log({averages, rings, step, sigma, pad, canvas, cssStep: 1353 * edge / 200,
  cssExtent: 1353 * edge / 200 * rings, cssSigma: sigma / 2 * 3149.35083 / canvas[1]});
