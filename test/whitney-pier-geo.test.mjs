import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const controls = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/geo-control-points.json'), 'utf8'));
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'public/js/world3d.js'), 'utf8');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/osm-base.geojson'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/osm-base-manifest.json'), 'utf8'));
const geoAudit = fs.readFileSync(path.join(root, 'tools/audit-whitney-pier-geo.mjs'), 'utf8');

test('Whitney Pier geographic origin is on the mapped Victoria Road feature extent', () => {
  const p = controls.recommendedSpawn;
  const b = controls.projectArea.boundingBox;
  assert.ok(p.lat >= b.south && p.lat <= b.north);
  assert.ok(p.lon >= b.west && p.lon <= b.east);
  assert.equal(controls.projectArea.osmWayId, 162492933);
});

test('recommended spawn is snapped to the Victoria Road centreline', () => {
  assert.equal(controls.roadSnappedSpawn.osmWayId, 162492933);
  assert.ok(controls.roadSnappedSpawn.offsetFromCenterlineMetres < 0.01);
  assert.ok(Math.abs(controls.roadSnappedSpawn.initialHeadingDegrees - 29.7381) < 0.001);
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

test('road graph is connected apart from one separate unnamed track and all building rings close', () => {
  const roads = snapshot.features.filter(f => f.properties.feature_class === 'road');
  const buildings = snapshot.features.filter(f => f.properties.feature_class === 'building');
  assert.equal(roads.length, 262);
  assert.equal(buildings.length, 939);
  for (const b of buildings) {
    assert.equal(b.geometry.type, 'Polygon');
    const ring = b.geometry.coordinates[0];
    assert.deepEqual(ring[0], ring.at(-1));
  }
  const adjacency = new Map();
  for (const road of roads) {
    const ids = road.properties.osm_nodes || [];
    for (const id of ids) if (!adjacency.has(String(id))) adjacency.set(String(id), new Set());
    for (let i = 1; i < ids.length; i++) {
      const a = String(ids[i-1]), b = String(ids[i]);
      adjacency.get(a).add(b); adjacency.get(b).add(a);
    }
  }
  const seen = new Set(), components = [];
  for (const node of adjacency.keys()) if (!seen.has(node)) {
    const stack = [node]; seen.add(node); let count = 0;
    while (stack.length) {
      const current = stack.pop(); count++;
      for (const next of adjacency.get(current)) if (!seen.has(next)) { seen.add(next); stack.push(next); }
    }
    components.push(count);
  }
  components.sort((a,b) => b-a);
  assert.deepEqual(components, [1365,53]);
  assert.deepEqual(controls.roadGraphAudit.isolatedComponent.osmWayId, 162493385);
  assert.equal(controls.roadGraphAudit.mainComponent.ways, 261);
});

test('live geographic audit reports the connected street network and isolated track separately', () => {
  assert.match(geoAudit, /mainRoadNetworkConnected/);
  assert.match(geoAudit, /isolatedComponentIsNonStreetTrack/);
  assert.match(geoAudit, /graph\.components/);
  assert.match(geoAudit, /162493385/);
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

test('complete 2018 provincial LiDAR coverage is indexed for the project area', () => {
  const lidar = JSON.parse(fs.readFileSync(path.join(root, 'research/whitney-pier/lidar-coverage.json'), 'utf8'));
  assert.equal(lidar.project.projectNumber, 201801);
  assert.equal(lidar.coverage.complete2018Tiles, 9);
  assert.equal(lidar.coverage.tiles.length, 9);
  assert.equal(lidar.coverage.totalPoints, 177027320);
  assert.equal(lidar.coverage.totalLAZSizeGB, 0.543);
  assert.equal(lidar.project.verticalDatum, 'CGVD2013');
  assert.ok(lidar.project.accuracy.NVA_RMSEz_cm <= 10);
  assert.ok(lidar.project.accuracy.VVA_RMSEz_cm <= 20);
  assert.equal(lidar.derivedSheets.length, 2);
  for (const sheet of lidar.derivedSheets) {
    assert.equal(sheet.resolutionMetres, 1);
    for (const type of ['DEM','DSM','CHM','HILL','INT']) assert.ok(sheet.products.some(p => p.type === type));
  }
  assert.match(lidar.downloadStatus, /not yet been downloaded/);
});

test('current street names are reconciled without overwriting source OSM names', () => {
  const galicia = controls.streetNameCorrections.find(x => x.displayName === 'Galicia Street');
  const summit = controls.streetNameCorrections.find(x => x.displayName === 'Summit Street');
  assert.deepEqual(galicia.osmWayIds, [162492228]);
  assert.equal(galicia.sourceName, 'Middle Street');
  assert.deepEqual(summit.osmWayIds, [162492705,162492706,162492707,162492708]);
  assert.equal(summit.sourceName, 'Summitt Street');
  assert.ok(controls.unresolvedStreetGeometry.some(x => x.officialName === 'Francis Street'));
  assert.match(server, /Galicia Street/);
  assert.match(server, /Summit Street/);
});

test('archived OSM snapshot is source-attributed and has closed building footprints', () => {
  assert.equal(snapshot.type, 'FeatureCollection');
  assert.equal(snapshot.metadata.source, 'OpenStreetMap contributors');
  assert.equal(snapshot.metadata.license, 'ODbL-1.0');
  assert.equal(snapshot.features.length, manifest.counts.features);
  assert.equal(manifest.counts.roads, 262);
  assert.equal(manifest.counts.buildings, 939);
  const buildings = snapshot.features.filter(f => f.properties.feature_class === 'building');
  assert.equal(buildings.length, 939);
  const roadFeatures = snapshot.features.filter(f => f.properties.feature_class === 'road');
  assert.equal(roadFeatures.length, 262);
  assert.ok(roadFeatures.every(f => Array.isArray(f.properties.osm_nodes) && f.properties.osm_nodes.length >= 2));
  for (const feature of buildings) {
    assert.equal(feature.geometry.type, 'Polygon');
    const ring = feature.geometry.coordinates[0];
    assert.ok(ring.length >= 4);
    assert.deepEqual(ring[0], ring[ring.length - 1], String(feature.properties.osm_id));
  }
});

test('archived OSM snapshot contains the four target geographic anchors', () => {
  const ids = new Set(snapshot.features.map(f => Number(f.properties.osm_id)));
  for (const id of [1582520844,1582520846,585144720,585144752,162492894,162493660]) assert.ok(ids.has(id), String(id));
});

test('Victoria Road overpass geometry intersects the mapped Sydney Coal Railway', () => {
  const bridge = snapshot.features.find(f => Number(f.properties.osm_id) === 162492894);
  const railway = snapshot.features.find(f => Number(f.properties.osm_id) === 162493660);
  assert.ok(bridge && railway);
  assert.equal(bridge.properties.source_tags.bridge, 'yes');
  assert.equal(bridge.properties.source_tags.layer, '1');
  const orient = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const on = (a,b,p) => p[0]>=Math.min(a[0],b[0])-1e-9&&p[0]<=Math.max(a[0],b[0])+1e-9&&p[1]>=Math.min(a[1],b[1])-1e-9&&p[1]<=Math.max(a[1],b[1])+1e-9;
  const intersects = (a,b,c,d) => {
    const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
    if (((o1<0&&o2>0)||(o1>0&&o2<0))&&((o3<0&&o4>0)||(o3>0&&o4<0))) return true;
    return (Math.abs(o1)<1e-9&&on(a,b,c))||(Math.abs(o2)<1e-9&&on(a,b,d))||(Math.abs(o3)<1e-9&&on(c,d,a))||(Math.abs(o4)<1e-9&&on(c,d,b));
  };
  const a=bridge.geometry.coordinates,b=railway.geometry.coordinates;
  let crossing=false;
  for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++)if(intersects(a[i-1],a[i],b[j-1],b[j]))crossing=true;
  assert.ok(crossing, 'bridge way must intersect the railway geometry');
});

test('server serves the archived Whitney Pier snapshot inside its geographic bounds', () => {
  assert.ok(server.includes('osm-base.geojson'));
  assert.ok(server.includes('getWhitneySnapshotData'));
  assert.ok(server.includes('whitneySnapshotData'));
  assert.ok(server.includes('snapshot: true'));
});

test('additive digital twin preview preserves the canonical baseline and its driving controls', () => {
  const baseline = fs.readFileSync(path.join(root, 'Victoria Road, Whitney Pier.html'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const preview = fs.readFileSync(path.join(root, 'public/whitney-pier-digital-twin.html'), 'utf8');
  assert.equal(index, baseline);
  assert.match(preview, /loadWhitneyGeoWorld\(\)/);
  assert.match(preview, /fetch\('\/api\/roads/);
  assert.match(preview, /geoBuildRoad/);
  assert.match(preview, /geoBuildBuilding/);
  assert.match(preview, /geoCanOccupy/);
  assert.match(preview, /GAS\+/);
  assert.match(preview, /HENRY ST PUB/);
  assert.match(preview, /MURAL SITE/);
  assert.match(preview, /el\.onpointerdown/);
  assert.match(preview, /ArrowUp/);
  const scriptStart = preview.lastIndexOf('<script>');
  const scriptEnd = preview.indexOf('</script>', scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart);
  assert.doesNotThrow(() => new Function(preview.slice(scriptStart + 8, scriptEnd)));
});

test('named landmark anchors have valid WGS84 coordinates and source identifiers', () => {
  for (const p of controls.anchors.filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon))) {
    assert.ok(p.lat >= -90 && p.lat <= 90, p.id);
    assert.ok(p.lon >= -180 && p.lon <= 180, p.id);
    assert.ok(p.osmId, p.id);
    assert.ok(p.source, p.id);
  }
});
