import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLengthMetres, buildingDimensions, roadWidthMetres, validClosedFootprint } from '../public/js/osm-geometry.js';

test('OSM lengths normalize metres and imperial feet', () => {
  assert.equal(parseLengthMetres('12 m'), 12);
  assert.equal(parseLengthMetres('30 ft'), 9.144);
  assert.equal(parseLengthMetres("10'"), 3.048);
  assert.equal(parseLengthMetres('unknown'), null);
});

test('building dimensions distinguish source heights from estimates', () => {
  assert.ok(Math.abs(buildingDimensions({ height: '24 ft' }).height - 7.3152) < 1e-9);
  assert.equal(buildingDimensions({ height: '24 ft' }).heightSource, 'osm-height');
  assert.equal(buildingDimensions({ 'building:levels': '2' }).height, 6.2);
  assert.equal(buildingDimensions({ 'building:levels': '2' }).heightSource, 'estimated-from-levels');
  assert.equal(buildingDimensions({}).heightSource, 'estimated-default');
});

test('road width uses explicit width, then lanes, then road class', () => {
  assert.equal(roadWidthMetres({ highway: 'residential', width: '8 m' }), 8);
  assert.equal(roadWidthMetres({ highway: 'primary', lanes: '2' }), 7.4);
  assert.equal(roadWidthMetres({ highway: 'residential' }), 6);
});

test('building footprint must be a closed finite ring', () => {
  const ring = [{lat:1,lon:2},{lat:1,lon:3},{lat:2,lon:3},{lat:1,lon:2}];
  assert.equal(validClosedFootprint(ring), true);
  assert.equal(validClosedFootprint(ring.slice(0,3)), false);
  assert.equal(validClosedFootprint([...ring.slice(0,3),{lat:NaN,lon:2}]), false);
});
