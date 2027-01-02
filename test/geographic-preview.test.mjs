import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const preview = fs.readFileSync(new URL('../public/whitney-pier-digital-twin.html', import.meta.url), 'utf8');

test('geographic preview inline JavaScript parses without syntax errors', () => {
  const inline = preview.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
  assert.ok(inline, 'expected the geographic preview inline script');
  assert.doesNotThrow(() => new vm.Script(inline));
});

test('geographic preview includes a GTA-style minimap and expandable world map', () => {
  assert.match(preview, /id="geo-mini"/);
  assert.match(preview, /id="geo-map-overlay"/);
  assert.match(preview, /id="geo-map-toggle"/);
  assert.match(preview, /geo-map-recenter/);
  assert.match(preview, /e\.key\.toLowerCase\(\)==='m'/);
  assert.match(preview, /function geoOpenMap/);
  assert.match(preview, /function geoCloseMap/);
});

test('map tracks approximate player coordinates and supports waypoint placement', () => {
  assert.match(preview, /function geoPlayerLatLon/);
  assert.match(preview, /geoMapState.miniPlayer.setLatLng/);
  assert.match(preview, /geoMapState.fullPlayer.setLatLng/);
  assert.match(preview, /geoMapState\.full\.on\('click'/);
  assert.match(preview, /straight-line distance/);
  assert.match(preview, /APPROXIMATE/);
});

test('geographic map includes named Whitney Pier landmarks', () => {
  assert.match(preview, /GAS\+/);
  assert.match(preview, /HENRY ST PUB/);
  assert.match(preview, /MURAL SITE/);
  assert.match(preview, /NS-28 OVERPASS/);
});

test('geographic world uses textured roads, estimated sidewalks and shared detailed building materials', () => {
  assert.match(preview, /function geoMakeTexture/);
  assert.match(preview, /geoRoadMaterials.sidewalk/);
  assert.match(preview, /geoRoadMaterials.marking/);
  assert.match(preview, /const geoBuildingMaterials=geoBuildingPalette.map/);
  assert.match(preview, /geoBuildingMaterials\[paletteIndex\]/);
  assert.match(preview, /groundTexture.repeat.set/);
});

test('Canadian Tire fuel site receives a mapped procedural canopy and pump detail layer', () => {
  assert.match(preview, /function geoBuildGasStationDetail/);
  assert.match(preview, /procedural reconstruction anchored to OSM fuel-site polygon/);
  assert.match(preview, /geoBuildGasStationDetail\(data\)/);
});

test('baseline procedural vegetation is retained and aligned through mapped landmarks', () => {
  assert.match(preview, /geoBaselineDecorGroup/);
  assert.match(preview, /baseline procedural vegetation/);
  assert.match(preview, /realGas=geoLocal/);
  assert.match(preview, /realPub=geoLocal/);
  assert.match(preview, /grass\.count=Math\.min\(baselineGrassCount,24000\)/);
});

test('original baseline time, weather and lighting controls remain in the geographic preview', () => {
  assert.match(preview, /const skies=/);
  assert.match(preview, /function weather/);
  assert.match(preview, /function light/);
  assert.match(preview, /weather\(1\)/);
  assert.match(preview, /const geoLegacyWorldObjects=/);
});


test('geographic preview reports startup progress and restores the playable baseline on failure', () => {
  assert.match(preview, /id="startup-status"/);
  assert.match(preview, /Loading archived Whitney Pier streets and buildings/);
  assert.match(preview, /Original playable scene remains active/);
  assert.match(preview, /3D engine failed to load/);
});

test('geographic preview yields during large map construction and uses a downward driving view', () => {
  assert.match(preview, /i%45===0\)await new Promise\(requestAnimationFrame\)/);
  assert.match(preview, /i%60===0\)await new Promise\(requestAnimationFrame\)/);
  assert.match(preview, /C\.rotation\.set\(-\.13,yaw,0\)/);
  assert.match(preview, /R\.setPixelRatio\(Math\.min\(devicePixelRatio,1\.25\)\)/);
});

test('map tile failures do not prevent the 3D scene from starting', () => {
  assert.match(preview, /try\{geoInitMap\(\)\}catch\(error\)/);
  assert.match(preview, /setInterval\(\(\)=>\{try\{geoUpdateMap\(\)\}/);
});

test('procedural canvas textures call fillRect with all four required arguments', () => {
  assert.match(preview, /x\.fillRect\(rand\(\)\*256,rand\(\)\*256,1\+rand\(\)\*2,1\+rand\(\)\*2\)/);
  assert.match(preview, /x\.fillRect\(rand\(\)\*256,rand\(\)\*256,1\+rand\(\)\*3,1\+rand\(\)\*3\)/);
  assert.doesNotMatch(preview, /x\.fillRect\(rand\(\)\*256,rand\(\)\*256,1\+rand\(\)\*2\)/);
  assert.doesNotMatch(preview, /x\.fillRect\(rand\(\)\*256,rand\(\)\*256,1\+rand\(\)\*3\)/);
});

test('original Victoria Road baseline remains the default playable world after geographic data loads', () => {
  assert.match(preview, /const geoLegacyWorldObjects=S\.children\.filter\(o=>!geoPreserved\.has\(o\)&&o!==geoGroup\)/);
  assert.match(preview, /geoGroup\.visible=false;geoMode=false;geoWorldReady=true/);
  assert.match(preview, /Original baseline remains active/);
  assert.doesNotMatch(preview, /traffic\.length=0;people\.forEach\(p=>p\.g\.visible=false\)/);
  assert.match(preview, /geoLegacyWorldObjects\.forEach\(o=>o\.visible=false\)/);
  assert.match(preview, /geoLegacyWorldObjects\.forEach\(o=>o\.visible=true\)/);
});

test('baseline and geographic worlds have explicit reversible controls and preserve map tracking', () => {
  assert.match(preview, /id="geo-world-toggle"/);
  assert.match(preview, /function geoSetWorldMode\(useGeo\)/);
  assert.match(preview, /geoBaselineToGeo\(pos\.x\+bend\(pos\.z\),pos\.z\)/);
  assert.match(preview, /geoGeoToBaseline\(pos\.x,pos\.z\)/);
  assert.match(preview, /geo-world-toggle.*addEventListener\('click'/s);
  assert.match(preview, /e\.key\.toLowerCase\(\)==='g'/);
});

test('baseline player tracking and vegetation alignment account for the original curved-road offset', () => {
  assert.match(preview, /baseGas=\{x:18\+bend\(-108\),z:-108\},basePub=\{x:15\.5\+bend\(-273\),z:-273\}/);
  assert.match(preview, /geoBaselineToGeo\(pos\.x\+bend\(pos\.z\),pos\.z\)/);
  assert.match(preview, /geoBaselineDecorGroup\.position\.set\(t\.tx,0,t\.tz\)/);
  assert.match(preview, /pos\.set\(baseline\.x-bend\(baseline\.z\),7\.7,baseline\.z\)/);
});

test('archived railway ways render as 3D track geometry rather than metadata only', () => {
  assert.match(preview, /function geoBuildRailway\(railway\)/);
  assert.match(preview, /for\(const railway of data\.railways\|\|\[\]\)/);
  assert.match(preview, /new T\.InstancedMesh\(new T\.BoxGeometry\(2\.55,\.14,\.22\)/);
  assert.match(preview, /new T\.TubeGeometry\(curve/);
  assert.match(preview, /railwaysBuilt/);
  assert.match(preview, /bridgeRailwayWayId:162493660/);
});

test('confirmed on-foot movement speeds and mobile hold-to-run control are preserved', () => {
  assert.match(preview, /id="run"/);
  assert.match(preview, /sprinting=true/);
  assert.match(preview, /const footSpeed=\(sprinting\|\|keys\.Shift\)\?4\.6:2\.8/);
  assert.match(preview, /speed\+gas\*9\*dt/);
  assert.match(preview, /,22\)/);
});

test('geographic mode does not permanently alter original baseline vegetation or weather', () => {
  assert.match(preview, /baselineGrassCount=grass\.count,baselineTuftVisible=tuft\.visible/);
  assert.match(preview, /grass\.count=baselineGrassCount;tuft\.visible=baselineTuftVisible/);
  assert.match(preview, /grass\.count=Math\.min\(baselineGrassCount,24000\);tuft\.visible=true/);
  assert.match(preview, /geoMode=true;[\s\S]{0,120}weather\(si\)/);
  assert.match(preview, /geoBaselineDecorGroup\.position\.set\(0,0,0\)/);
  assert.match(preview, /geoMode=false;[\s\S]{0,240}weather\(si\)/);
});
