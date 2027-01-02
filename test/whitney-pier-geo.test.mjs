import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const controls = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/geo-control-points.json'), 'utf8'));
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'public/js/world3d.js'), 'utf8');

test('Whitney Pier geographic origin is on the mapped Victoria Road feature extent', () => {
  const p = controls.recommendedSpawn;
  const b = controls.projectArea.boundingBox;
  assert.ok(p.lat >= b.south && p.lat <= b.north);
  assert.ok(p.lon >= b.west && p.lon <= b.east);
  assert.equal(controls.projectArea.osmWayId, 162492933);
});

test('expanded OSM coverage includes the named street network and full source counts', () => {
  assert.equal(controls.dataCoverage.counts.roadSegments, 262);
  assert.equal(controls.dataCoverage.counts.uniqueNamedRoads, 60);
  assert.equal(controls.dataCoverage.counts.buildingFootprints, 939);
  assert.equal(controls.dataCoverage.counts.closedBuildingFootprints, 939);
  for (const name of ['Victoria Road','Henry Street','Bay Street','Hankard Street','Laurier Street','Church Street','Jameson Street','Webster Street']) {
    assert.ok(controls.dataCoverage.namedRoads.includes(name), name);
  }
});

test('GAS+, Henry St Pub, mural building and bridge have source-backed OSM anchors', () => {
  const expected = {
    'gas-plus-site': 1582520846,
    'henry-st-pub-building': 585144720,
    'discount-dollar-mural-building': 585144752,
    'victoria-road-overpass': 162492894,
  };
  for (const [id, osmId] of Object.entries(expected)) {
    const p = controls.anchors.find(x => x.id === id);
    assert.ok(p, id);
    assert.equal(p.osmId, osmId, id);
    assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon), id);
    assert.ok(p.source.startsWith('https://'), id);
    if (id === 'victoria-road-overpass') { assert.equal(p.attributes.crossingRailwayOsmId, 162493660); assert.ok(p.attributes.crossingPoint); }
  }
});

test('unresolved facade, elevation, welcome sign, tree and utility data remain explicit', () => {
  const ids = controls.unresolvedLandmarks.map(x => x.id);
  for (const id of ['mural-facade','overpass-elevation','whitney-pier-welcome-signs','tree-inventory','power-pole-completeness']) assert.ok(ids.includes(id), id);
  assert.equal(controls.dataCoverage.counts.buildingsWithHeight, 0);
  assert.equal(controls.dataCoverage.counts.buildingsWithMaterial, 0);
  assert.equal(controls.dataCoverage.counts.mappedTreeNodes, 0);
});

test('OSM API requests road, building, multipolygon, railway and power source geometry', () => {
  assert.match(server, /relation\["type"="multipolygon"\]\["building"\]/);
  assert.match(server, /way\["railway"\]/);
  assert.match(server, /way\["power"\]/);
  assert.match(server, /node\["power"="pole"\]/);
  assert.ok(server.includes('buildingRelations'));
  assert.ok(server.includes('railways'));
  assert.ok(server.includes('landmarks'));
});

test('renderer requests expanded geographic coverage and preserves multipolygon holes', () => {
  assert.match(world, /r=0\.009/);
  assert.match(world, /data\.buildingRelations/);
  assert.match(world, /shape\.holes\.push/);
  assert.match(world, /PlaneGeometry\(2400,2400\)/);
});

test('named landmark anchors have valid WGS84 coordinates and source identifiers', () => {
  for (const p of controls.anchors.filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon))) {
    assert.ok(p.lat >= -90 && p.lat <= 90, p.id);
    assert.ok(p.lon >= -180 && p.lon <= 180, p.id);
    assert.ok(p.osmId, p.id);
    assert.ok(p.source, p.id);
  }
});
