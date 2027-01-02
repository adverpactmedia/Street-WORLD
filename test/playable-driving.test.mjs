import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { circleIntersectsFootprint } from '../public/js/footprint-collision.js';

const square = [
  { x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 },
  { x: 0, z: 10 }, { x: 0, z: 0 },
];
const lShape = [
  { x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 2 },
  { x: 2, z: 2 }, { x: 2, z: 6 }, { x: 0, z: 6 }, { x: 0, z: 0 },
];

test('building footprint collision blocks a point inside the real polygon', () => {
  assert.equal(circleIntersectsFootprint({ x: 1, z: 5 }, 0.3, lShape), true);
});

test('concave footprint does not block open space inside its bounding box', () => {
  assert.equal(circleIntersectsFootprint({ x: 5, z: 5 }, 0.3, lShape), false);
});

test('vehicle radius collides with a nearby exterior wall', () => {
  assert.equal(circleIntersectsFootprint({ x: -0.4, z: 5 }, 0.5, square), true);
  assert.equal(circleIntersectsFootprint({ x: -0.7, z: 5 }, 0.5, square), false);
});

test('building courtyard holes remain traversable when the vehicle fits', () => {
  const courtyard = [
    { x: 3, z: 3 }, { x: 7, z: 3 }, { x: 7, z: 7 },
    { x: 3, z: 7 }, { x: 3, z: 3 },
  ];
  assert.equal(circleIntersectsFootprint({ x: 5, z: 5 }, 0.5, square, [courtyard]), false);
  assert.equal(circleIntersectsFootprint({ x: 3.2, z: 5 }, 0.5, square, [courtyard]), true);
});

test('gameplay permits driving beyond mapped road edges and substeps vehicle movement', () => {
  const main = fs.readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /!P\.car\s*\|\|\s*world3d\.isNearRoad\(next\.lat,\s*next\.lon,\s*7\)/);
  assert.match(main, /const steps = Math\.max\(1, Math\.ceil\(Math\.abs\(travel\) \/ 0\.55\)\)/);
  assert.match(main, /if \(!world3d\.canOccupy\(next\.lat, next\.lon, radius\)\)/);
  assert.match(main, /world3d\.randomRoadRoute\(P\.lat, P\.lon, 35\)/);
  assert.match(main, /route\.reduce\(\(best, point, i\) => distM\(P, point\) < distM\(P, route\[best\]\) \? i : best, 0\)/);
});

test('world renderer uses polygon footprints and applies its generated ground texture', () => {
  const world = fs.readFileSync(new URL('../public/js/world3d.js', import.meta.url), 'utf8');
  assert.match(world, /circleIntersectsFootprint\(p,radius,b\.outer,b\.holes\)/);
  assert.match(world, /outer:local,holes:localHoles/);
  assert.match(world, /materials\.ground\.map=this\.groundTexture/);
});
