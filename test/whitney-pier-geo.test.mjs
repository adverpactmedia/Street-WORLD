import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const controls = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/geo-control-points.json'), 'utf8'));

test('Whitney Pier geographic origin is on the mapped Victoria Road feature extent', () => {
  const p = controls.recommendedSpawn;
  const b = controls.projectArea.boundingBox;
  assert.ok(p.lat >= b.south && p.lat <= b.north);
  assert.ok(p.lon >= b.west && p.lon <= b.east);
  assert.equal(controls.projectArea.osmWayId, 162492933);
});

test('named landmark anchors have valid WGS84 coordinates and source identifiers', () => {
  for (const p of controls.anchors.filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon))) {
    assert.ok(p.lat >= -90 && p.lat <= 90, p.id);
    assert.ok(p.lon >= -180 && p.lon <= 180, p.id);
    assert.ok(p.osmId, p.id);
    assert.ok(p.source, p.id);
  }
});

test('unverified landmarks are explicitly withheld from procedural placement', () => {
  for (const p of controls.unresolvedLandmarks) {
    assert.equal(p.required, true);
    assert.match(p.status, /not georeferenced|not yet tied/);
  }
});
