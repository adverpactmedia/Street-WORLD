#!/usr/bin/env node
// Audits the local OSM-backed world endpoint around the verified Victoria Road origin.
const origin = { lat: 46.1551961, lon: -60.1827915 };
const base = process.env.STREETWORLD_URL || 'http://127.0.0.1:3002';
const url = new URL('/api/roads', base);
url.searchParams.set('lat', String(origin.lat));
url.searchParams.set('lon', String(origin.lon));
url.searchParams.set('r', '0.0045');

const rad = d => d * Math.PI / 180;
const local = (p, ref) => ({
  x: (p.lon - ref.lon) * 111320 * Math.cos(rad(ref.lat)),
  z: -(p.lat - ref.lat) * 110540,
});
function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const den = dx * dx + dz * dz;
  const t = den ? Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.z-a.z)*dz) / den)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}
function nearestRoadDistance(point, roads, name) {
  const p = local(point, origin);
  let best = Infinity;
  for (const road of roads.filter(r => r.name === name)) {
    for (let i = 1; i < (road.geometry || []).length; i++) {
      best = Math.min(best, pointSegmentDistance(p, local(road.geometry[i-1], origin), local(road.geometry[i], origin)));
    }
  }
  return Number.isFinite(best) ? Number(best.toFixed(2)) : null;
}

const response = await fetch(url);
if (!response.ok) throw new Error(`OSM endpoint failed: HTTP ${response.status} at ${url}`);
const data = await response.json();
const roads = data.roads || [];
const buildings = data.buildings || [];
const names = [...new Set(roads.map(r => r.name).filter(Boolean))].sort();
const required = ['Victoria Road', 'Henry Street'];
const missing = required.filter(name => !names.includes(name));
const pub = { lat: 46.1554270, lon: -60.1827745 };
const pubRoadDistance = nearestRoadDistance(pub, roads, 'Victoria Road');
const report = {
  origin,
  queryRadiusDegrees: 0.0045,
  source: data.source || 'unknown',
  fetchedAt: data.fetchedAt || null,
  roadSegments: roads.length,
  buildingFootprints: buildings.length,
  namedRoads: names,
  requiredRoadsPresent: required.filter(name => names.includes(name)),
  missingRequiredRoads: missing,
  henryStreetPubToVictoriaRoadCentrelineMetres: pubRoadDistance,
  checks: {
    victoriaRoadPresent: names.includes('Victoria Road'),
    henryStreetPresent: names.includes('Henry Street'),
    pubReferenceWithin35mOfVictoriaRoad: pubRoadDistance !== null && pubRoadDistance <= 35,
    nonEmptyBuildingFootprints: buildings.length > 0,
  },
};
console.log(JSON.stringify(report, null, 2));
if (missing.length || !report.checks.pubReferenceWithin35mOfVictoriaRoad || !report.checks.nonEmptyBuildingFootprints) process.exitCode = 1;
