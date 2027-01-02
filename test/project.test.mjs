import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
test('all runtime entry points and new map module exist', () => {
  for (const p of ['server.js','public/index.html','public/gameplay.html','public/js/main.js','public/js/worldmap.js','tools/setup.mjs','tools/smoke-test.mjs']) assert.ok(fs.existsSync(path.join(root,p)), `missing ${p}`);
});
test('world map is wired into the playable frontend', () => {
  const html=read('public/gameplay.html'), main=read('public/js/main.js');
  assert.match(html,/id="worldmap"/); assert.match(html,/id="mapopen"/); assert.match(html,/leaflet\.js/);
  assert.match(main,/import \{ WorldMap \}/); assert.match(main,/new WorldMap/); assert.match(main,/KeyM/);
});
test('vehicle classes and theft interaction are present', () => {
  const main=read('public/js/main.js');
  for (const type of ['civilian','police','military']) assert.ok(main.includes(`'${type}'`), `missing ${type} vehicle`);
  assert.match(main,/function toggleCar\(\)/); assert.match(main,/nearby\.stolen = true/);
});
test('server exposes health, map bounds and photo coverage endpoints', () => {
  const server=read('server.js');
  assert.match(server,/app\.get\('\/health'/); assert.match(server,/app\.get\('\/api\/world'/); assert.match(server,/app\.get\('\/api\/coverage'/);
});
test('setup scripts and deployment metadata are present', () => {
  const pkg=JSON.parse(read('package.json'));
  assert.equal(pkg.version,'0.6.0'); assert.ok(pkg.scripts.setup); assert.ok(pkg.scripts.doctor); assert.ok(pkg.scripts.smoke);
  assert.match(read('Dockerfile'),/npm ci/); assert.match(read('render.yaml'),/healthCheckPath: \/health/);
});


test('story missions are sourced, fictionalized, and integrated into gameplay', () => {
  const catalog = JSON.parse(read('content/mission-stories.json'));
  assert.ok(catalog.length >= 3);
  for (const mission of catalog) {
    assert.ok(mission.id && mission.title && mission.inspiration && mission.source && mission.sourceLabel);
    assert.ok(mission.objectives.length >= 2);
    assert.match(mission.source, /^https:\/\//);
  }
  const main = read('public/js/main.js');
  assert.match(main, /fetch\('\/api\/missions'/);
  assert.match(main, /M\.stops/);
  assert.match(read('public/gameplay.html'), /id="mission-source"/);
});

test('server hardening includes bounded websocket inputs and origin checks', () => {
  const server = read('server.js');
  assert.match(server, /X-Content-Type-Options/);
  assert.match(server, /maxPayload: 1024/);
  assert.match(server, /new URL\(origin\)\.host !== req\.headers\.host/);
  assert.match(server, /players\.size >= 100/);
  assert.match(server, /100_000/);
  assert.match(server, /redirect: 'error'/);
});


test('crime sandbox story arcs include cybercrime, homicide, organized crime and heist themes', () => {
  const catalog = JSON.parse(read('content/mission-stories.json'));
  for (const category of ['cybercrime-investigation','homicide-investigation','organized-crime-investigation','heist-story']) {
    const mission = catalog.find((m) => m.category === category);
    assert.ok(mission, `missing ${category}`);
    assert.ok(mission.source.startsWith('https://'));
    assert.ok(mission.objectives.length >= 2);
  }
});


test('world movement is continuous and independent of street-photo capture points', () => {
  const main = read('public/js/main.js');
  const world = read('public/js/world3d.js');
  assert.match(main, /WALK_SPEED:\s*2\.8/);
  assert.match(main, /RUN_SPEED:\s*4\.6/);
  assert.match(main, /DRIVE_SPEED:\s*22/);
  assert.match(main, /offsetBy\(P\.lat, P\.lon/);
  assert.match(main, /world3d\.update\(P\.lat, P\.lon\)/);
  assert.match(main, /new World3D\(scene\)/);
  assert.match(world, /\/api\/roads/);
  assert.match(world, /BoxGeometry/);
  assert.doesNotMatch(main, /camera\.fov\s*=/);
});

test('visible vehicles are enterable and represented as 3D models', () => {
  const main = read('public/js/main.js');
  assert.match(main, /function makeCar\(/);
  assert.match(main, /VEHICLE_INTERACT_RANGE:\s*45/);
  assert.match(main, /c\.sprite\.visible && distM\(P, c\) <= CFG\.VEHICLE_INTERACT_RANGE/);
  assert.match(main, /DRIVE_SPEED:\s*22/);
});

test('server exposes cached OpenStreetMap vector geometry without a paid key', () => {
  const server = read('server.js');
  assert.match(server, /app\.get\('\/api\/roads'/);
  assert.match(server, /overpass-api\.de\/api\/interpreter/);
  assert.match(server, /way\[\"highway\"/);
  assert.match(server, /way\[\"building\"/);
});

test('continuous-world multiplayer updates do not depend on a current photograph', () => {
  const main = read('public/js/main.js');
  assert.match(main, /if \(started\) net\.send\(\{ t: 'pos'/);
  assert.doesNotMatch(main, /if \(started && current\) net\.send/);
});

test('3D gameplay can start without a Mapillary access token', () => {
  const main = read('public/js/main.js');
  const setup = read('tools/setup.mjs');
  assert.doesNotMatch(main, /Missing MAPILLARY_TOKEN/);
  assert.match(main, /world3d\.load\(P\.lat, P\.lon, true\)/);
  assert.match(setup, /3D world works without it/);
});

test('3D movement blocks building footprints but allows free-roam driving beyond roads', () => {
  const world = read('public/js/world3d.js');
  const main = read('public/js/main.js');
  assert.match(world, /canOccupy\(/);
  assert.match(world, /circleIntersectsFootprint\(/);
  assert.match(main, /world3d\.canOccupy\(next\.lat, next\.lon, radius\)/);
  assert.doesNotMatch(main, /!P\.car \|\| world3d\.isNearRoad/);
});


test('canonical Victoria Road baseline includes drive and walk controls', () => {
  const baseline = read('Victoria Road, Whitney Pier.html');
  assert.equal(read('public/index.html'), baseline, 'default route must serve the canonical baseline');
  assert.match(baseline, /id="mode"/);
  assert.match(baseline, /mode\.onclick=\(\)=>\{driving=!driving/);
  assert.match(baseline, /speed=T\.MathUtils\.clamp\(speed\+gas\*9\*dt,-5,22\)/);
  assert.match(baseline, /Drag up to drive, down to brake, sideways to steer/);
  assert.match(baseline, /ArrowUp/);
  assert.match(baseline, /navigator\.vibrate/);
});
