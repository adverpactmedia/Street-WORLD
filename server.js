import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PORT = env.PORT || 3000;
const MAPILLARY_TOKEN = env.MAPILLARY_TOKEN || '';
const ANTHROPIC_API_KEY = env.ANTHROPIC_API_KEY || '';
const ANTHROPIC_MODEL = env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const START = {
  lat: parseFloat(env.START_LAT || '46.1551961'),
  lon: parseFloat(env.START_LON || '-60.1827915'),
  name: env.START_NAME || 'Victoria Road, Whitney Pier (NS-28)',
};
const ADMIN_KEY = env.ADMIN_KEY || '';
const DATA_DIR = path.resolve(env.DATA_DIR || path.join(__dirname, 'data'));
for (const d of ['', 'faces_pending', 'faces_ok']) fs.mkdirSync(path.join(DATA_DIR, d), { recursive: true });

const app = express();
// Only trust a reverse proxy when explicitly configured; never trust arbitrary forwarded headers.
if (env.TRUST_PROXY === '1') app.set('trust proxy', 1);
const jsonSmall = express.json({ limit: '20kb' });
const jsonBig = express.json({ limit: '450kb' });
// Baseline browser security headers. External map/Three.js assets remain CDN-loaded by the current client.
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { etag: true, maxAge: '1h' }));
// Read-only access to committed field-research evidence (photos and manifests).
app.use('/research', express.static(path.join(__dirname, 'research'), { etag: true, maxAge: '1h', fallthrough: false }));
app.use('/faces-approved', express.static(path.join(DATA_DIR, 'faces_ok')));

// ---------- helpers ----------
const hits = new Map();
function limited(key, max, windowMs = 60_000) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > max;
}
setInterval(() => hits.clear(), 10 * 60_000).unref();
const clean = (s, n = 24) => String(s ?? '').replace(/[^\p{L}\p{N} _.'!?,-]/gu, '').trim().slice(0, n);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const ROAD_NAME_OVERRIDES = new Map([[162492228, 'Galicia Street'], [162492705, 'Summit Street'], [162492706, 'Summit Street'], [162492707, 'Summit Street'], [162492708, 'Summit Street']]);

// Lightweight health endpoint for deploy platforms and smoke tests.
app.get('/health', (_req, res) => res.json({ ok: true, service: 'streetworld', version: '0.6.0', mapillaryConfigured: !!MAPILLARY_TOKEN }));

// ---------- config ----------
app.get('/api/config', (_req, res) =>
  res.json({ start: START, hasMapillary: !!MAPILLARY_TOKEN, hasLLM: !!ANTHROPIC_API_KEY, uploads: !!ADMIN_KEY }));

// Cached OpenStreetMap vector geometry powers the playable 3D street environment.
// This is separate from street-level photographs: movement is continuous in world coordinates.
const roadCache = new Map();
const whitneySnapshot = readJson(path.join(__dirname, 'research/whitney-pier/osm-base.geojson'), null);
let whitneySnapshotData = null;
function snapshotPoints(coords) {
  return (coords || []).map(([lon, lat]) => ({ lat, lon }));
}
function getWhitneySnapshotData() {
  if (whitneySnapshotData) return whitneySnapshotData;
  const roads = [], buildings = [], buildingRelations = [], railways = [], power = [], landmarks = [];
  for (const feature of whitneySnapshot?.features || []) {
    const p = feature.properties || {}, tags = p.source_tags || {}, geometry = feature.geometry || {};
    const id = p.osm_id, cls = p.feature_class;
    if (geometry.type === 'LineString') {
      const points = snapshotPoints(geometry.coordinates);
      if (cls === 'road') roads.push({
        id, osmType: p.osm_type || 'way', nodes: p.osm_nodes || [], highway: tags.highway || '',
        name: ROAD_NAME_OVERRIDES.get(Number(id)) || tags.name || '', displayName: ROAD_NAME_OVERRIDES.get(Number(id)) || tags.name || '', sourceName: tags.name || '', ref: tags.ref || '', width: tags.width || null, lanes: tags.lanes || null,
        surface: tags.surface || '', sidewalk: tags.sidewalk || '', oneway: tags.oneway || '',
        bridge: tags.bridge || '', layer: tags.layer || '', maxheight: tags.maxheight || '',
        tunnel: tags.tunnel || '', service: tags.service || '', tags, geometry: points,
      });
      if (cls === 'railway') railways.push({ id, osmType: p.osm_type || 'way', railway: tags.railway || '', name: tags.name || '', usage: tags.usage || '', tags, geometry: points });
      if (cls === 'power-line' || cls === 'power-substation') power.push({ id, osmType: p.osm_type || 'way', power: tags.power || '', name: tags.name || '', operator: tags.operator || '', voltage: tags.voltage || '', tags, geometry: points });
    }
    if (geometry.type === 'Polygon' && cls === 'building') {
      const rings = geometry.coordinates || [];
      const outer = snapshotPoints(rings[0] || []);
      const innerRings = rings.slice(1).map(snapshotPoints);
      buildings.push({
        id, osmType: p.osm_type || 'way', building: tags.building || 'yes', name: tags.name || '',
        levels: tags['building:levels'] || null, height: tags.height || null,
        minHeight: tags.min_height || null, roofShape: tags['roof:shape'] || null,
        roofHeight: tags['roof:height'] || null, material: tags['building:material'] || tags.material || '',
        colour: tags['building:colour'] || tags.colour || '', tags, geometry: outer, innerRings,
      });
      if (/canadian tire|discount dollar|henry st/i.test(tags.name || '') || tags.amenity === 'pub') {
        landmarks.push({ id, osmType: p.osm_type || 'way', name: tags.name || '', feature: 'named-building', tags, geometry: outer });
      }
    }
    if (geometry.type === 'MultiPolygon' && cls === 'building') {
      for (const polygon of geometry.coordinates || []) {
        const rings = polygon || [];
        const outer = snapshotPoints(rings[0] || []);
        if (outer.length) buildingRelations.push({
          id, osmType: 'relation', building: tags.building || 'yes', name: tags.name || '',
          outerRings: [outer], innerRings: rings.slice(1).map(snapshotPoints), tags,
        });
      }
    }
    if (geometry.type === 'Polygon' && cls === 'fuel-site') {
      landmarks.push({ id, osmType: p.osm_type || 'way', name: tags.name || '', feature: 'fuel', tags, geometry: snapshotPoints(geometry.coordinates?.[0] || []) });
    }
    if (geometry.type === 'Point') {
      const point = snapshotPoints([geometry.coordinates])[0];
      if (cls === 'power-pole' || cls === 'tree' || cls === 'pub' || cls === 'fuel-site') {
        landmarks.push({ id, osmType: p.osm_type || 'node', name: tags.name || '', feature: cls, tags, geometry: [point] });
      }
    }
  }
  whitneySnapshotData = {
    roads, buildings, buildingRelations, railways, power, landmarks,
    source: '© OpenStreetMap contributors', license: 'ODbL-1.0',
    osmTimestamp: whitneySnapshot?.metadata?.retrieved_at || null,
    queryBounds: { south: 46.1475, west: -60.1930, north: 46.1630, east: -60.1760 },
    snapshot: true, fetchedAt: Date.now(),
  };
  return whitneySnapshotData;
}
app.get('/api/roads', async (req, res) => {
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  const radius = Math.min(0.009, Math.max(0.0045, Number(req.query.r) || 0.009));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) {
    return res.status(400).json({ error: 'valid lat/lon required' });
  }
  if (limited('roads:' + req.ip, 8, 60_000)) return res.status(429).json({ error: 'road data rate limit reached' });
  const key = `${lat.toFixed(3)},${lon.toFixed(3)},${radius.toFixed(4)}`;
  const hit = roadCache.get(key);
  if (hit && Date.now() - hit.time < 5 * 60_000) return res.json(hit.data);
  const snapshotBounds = whitneySnapshotData?.queryBounds || { south: 46.1475, west: -60.1930, north: 46.1630, east: -60.1760 };
  if (whitneySnapshot && lat >= snapshotBounds.south && lat <= snapshotBounds.north && lon >= snapshotBounds.west && lon <= snapshotBounds.east) {
    const data = getWhitneySnapshotData();
    roadCache.set(key, { time: Date.now(), data });
    return res.json(data);
  }
  const south = lat - radius, west = lon - radius, north = lat + radius, east = lon + radius;
  const query = `[out:json][timeout:35];(way["highway"](${south},${west},${north},${east});way["building"](${south},${west},${north},${east});relation["type"="multipolygon"]["building"](${south},${west},${north},${east});way["railway"](${south},${west},${north},${east});way["power"](${south},${west},${north},${east});node["power"="pole"](${south},${west},${north},${east});node["natural"="tree"](${south},${west},${north},${east});nwr["amenity"="fuel"](${south},${west},${north},${east});nwr["amenity"="pub"](${south},${west},${north},${east});way["shop"="variety_store"](${south},${west},${north},${east}););out geom;`;
  try {
    const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
    let upstream = null, upstreamError = '';
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            'user-agent': 'Streetworld/0.6.0 open-source prototype',
            accept: 'application/json',
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(40_000),
        });
        if (response.ok) { upstream = response; break; }
        upstreamError = 'HTTP ' + response.status;
      } catch (e) { upstreamError = e.message; }
    }
    if (!upstream) throw new Error('OpenStreetMap vector services unavailable: ' + upstreamError);
    const json = await upstream.json();
    const roads = [], buildings = [], buildingRelations = [], railways = [], power = [], landmarks = [];
    const elements = json.elements || [];
    const samePoint = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
    const assembleRings = (members, role) => {
      const pending = (members || []).filter(m => m.role === role && Array.isArray(m.geometry) && m.geometry.length >= 2)
        .map(m => m.geometry.map(p => ({ lat: p.lat, lon: p.lon })));
      const rings = [];
      while (pending.length) {
        const ring = pending.shift();
        let guard = pending.length + 2;
        while (!samePoint(ring[0], ring[ring.length - 1]) && guard-- > 0) {
          const end = ring[ring.length - 1], start = ring[0];
          const index = pending.findIndex(segment =>
            samePoint(segment[0], end) || samePoint(segment[segment.length - 1], end) ||
            samePoint(segment[segment.length - 1], start) || samePoint(segment[0], start));
          if (index < 0) break;
          let segment = pending.splice(index, 1)[0];
          if (samePoint(segment[0], end)) ring.push(...segment.slice(1));
          else if (samePoint(segment[segment.length - 1], end)) ring.push(...segment.reverse().slice(1));
          else if (samePoint(segment[segment.length - 1], start)) ring.unshift(...segment.slice(0, -1));
          else ring.unshift(...segment.reverse().slice(0, -1));
        }
        if (!samePoint(ring[0], ring[ring.length - 1])) continue;
        ring[ring.length - 1] = { ...ring[0] };
        rings.push(ring);
      }
      return rings;
    };
    const pointInRing = (point, ring) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a.lon > point.lon) !== (b.lon > point.lon) &&
            point.lat < (b.lat - a.lat) * (point.lon - a.lon) / (b.lon - a.lon) + a.lat) inside = !inside;
      }
      return inside;
    };
    for (const element of elements) {
      const tags = element.tags || {};
      if (element.type === 'node') {
        if ((tags.power === 'pole' || tags.natural === 'tree') && Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
          landmarks.push({ id: element.id, osmType: 'node', name: tags.name || '', feature: tags.power === 'pole' ? 'power-pole' : 'tree', tags, geometry: [{ lat: element.lat, lon: element.lon }] });
        }
        if ((tags.amenity === 'fuel' || tags.amenity === 'pub') && Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
          landmarks.push({ id: element.id, osmType: 'node', name: tags.name || '', feature: tags.amenity, tags, geometry: [{ lat: element.lat, lon: element.lon }] });
        }
        continue;
      }
      if (element.type === 'relation' && tags.type === 'multipolygon' && tags.building) {
        const outerRings = assembleRings(element.members, 'outer');
        const innerRings = assembleRings(element.members, 'inner');
        for (const outer of outerRings) {
          const holes = innerRings.filter(ring => pointInRing(ring[0], outer));
          buildingRelations.push({
            id: element.id, osmType: 'relation', building: tags.building, name: tags.name || '',
            outerRings: [outer], innerRings: holes, tags,
          });
        }
        continue;
      }
      if (element.type !== 'way' || !Array.isArray(element.geometry)) continue;
      const geometry = element.geometry.map((p) => ({ lat: p.lat, lon: p.lon }));
      if (tags.highway && geometry.length >= 2 && roads.length < 2600) {
        roads.push({
          id: element.id, osmType: 'way', nodes: element.nodes || [], highway: tags.highway, name: ROAD_NAME_OVERRIDES.get(Number(element.id)) || tags.name || '', displayName: ROAD_NAME_OVERRIDES.get(Number(element.id)) || tags.name || '', sourceName: tags.name || '', ref: tags.ref || '',
          width: tags.width || null, lanes: tags.lanes || null, surface: tags.surface || '',
          sidewalk: tags.sidewalk || '', oneway: tags.oneway || '', bridge: tags.bridge || '',
          layer: tags.layer || '', maxheight: tags.maxheight || '', tunnel: tags.tunnel || '',
          service: tags.service || '', tags, geometry,
        });
      }
      if (tags.building && geometry.length >= 4 && buildings.length < 1800) {
        buildings.push({
          id: element.id, osmType: 'way', building: tags.building, name: tags.name || '',
          levels: tags['building:levels'] || null, height: tags.height || null,
          minHeight: tags.min_height || null, roofShape: tags['roof:shape'] || null,
          roofHeight: tags['roof:height'] || null, material: tags['building:material'] || tags.material || '',
          colour: tags['building:colour'] || tags.colour || '',
          tags, geometry,
        });
      }
      if (tags.railway && railways.length < 500) {
        railways.push({ id: element.id, osmType: 'way', railway: tags.railway, name: tags.name || '', usage: tags.usage || '', tags, geometry });
      }
      if (tags.power && power.length < 500) {
        power.push({ id: element.id, osmType: 'way', power: tags.power, name: tags.name || '', operator: tags.operator || '', voltage: tags.voltage || '', tags, geometry });
      }
      if ((tags.amenity === 'fuel' || tags.amenity === 'pub' || tags.shop === 'variety_store' || /canadian tire|discount dollar|henry st/i.test(tags.name || '')) && geometry.length >= 2) {
        landmarks.push({ id: element.id, osmType: 'way', name: tags.name || '', feature: tags.amenity || tags.shop || 'named-place', tags, geometry });
      }
    }
    const data = {
      roads, buildings, buildingRelations, railways, power, landmarks,
      source: '© OpenStreetMap contributors', license: 'ODbL-1.0',
      osmTimestamp: json.osm3s?.timestamp_osm_base || null,
      queryBounds: { south, west, north, east }, fetchedAt: Date.now(),
    };
    roadCache.set(key, { time: Date.now(), data });
    if (roadCache.size > 40) roadCache.delete(roadCache.keys().next().value);
    return res.json(data);
  } catch (e) {
    return res.status(502).json({ error: 'Could not load OpenStreetMap road geometry', detail: e.message });
  }
});

// ---------- Mapillary photos ----------
const FULL = 'id,computed_geometry,geometry,computed_compass_angle,compass_angle,is_pano,thumb_2048_url,sequence,captured_at,creator,width,height';
const MIN = 'id,computed_geometry,geometry,computed_compass_angle,compass_angle,is_pano,thumb_2048_url,sequence,captured_at';
const qCache = new Map();
async function mapillary(bbox, fields) {
  const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(MAPILLARY_TOKEN)}&fields=${fields}&bbox=${bbox}&limit=400`;
  return fetch(url, { signal: AbortSignal.timeout(12000) });
}
app.get('/api/images', async (req, res) => {
  if (!MAPILLARY_TOKEN) return res.status(500).json({ error: 'MAPILLARY_TOKEN is not set' });
  const lat = parseFloat(req.query.lat), lon = parseFloat(req.query.lon);
  const r = Math.min(parseFloat(req.query.r) || 0.0025, 0.004); // Mapillary: bbox must stay under 0.01 degrees
  if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({ error: 'bad lat/lon' });
  if (limited('img' + req.ip, 60)) return res.status(429).json({ error: 'slow down' });
  const bbox = [lon - r, lat - r, lon + r, lat + r].map((n) => n.toFixed(5)).join(',');
  const hit = qCache.get(bbox);
  if (hit && Date.now() - hit.t < 120_000) return res.json({ images: hit.images });
  try {
    let resp = await mapillary(bbox, FULL);
    if (!resp.ok) resp = await mapillary(bbox, MIN); // fall back if an optional field is rejected
    if (!resp.ok) return res.status(502).json({ error: 'Mapillary error ' + resp.status });
    const json = await resp.json();
    const images = (json.data || [])
      .filter((d) => d.thumb_2048_url && (d.computed_geometry || d.geometry))
      .map((d) => {
        const g = d.computed_geometry || d.geometry;
        return {
          id: d.id, lon: g.coordinates[0], lat: g.coordinates[1],
          compass: d.computed_compass_angle ?? d.compass_angle ?? 0,
          pano: !!d.is_pano, url: d.thumb_2048_url,
          seq: d.sequence || d.sequence_id || '', t: d.captured_at || 0,
          user: d.creator?.username || '', w: d.width || 0, h: d.height || 0,
        };
      });
    qCache.set(bbox, { t: Date.now(), images });
    if (qCache.size > 200) qCache.delete(qCache.keys().next().value);
    res.json({ images });
  } catch {
    res.status(502).json({ error: 'Could not reach Mapillary' });
  }
});

// Image proxy with a small cache. Only Mapillary/Facebook CDN hosts. Not a bulk downloader (rate limited).
const imgCache = new Map();
app.get('/api/img', async (req, res) => {
  try {
    if (limited('pic' + req.ip, 240)) return res.status(429).send('slow down');
    const u = new URL(String(req.query.u || ''));
    const hostAllowed = (host, root) => host === root || host.endsWith('.' + root);
    if (!(u.protocol === 'https:' && (hostAllowed(u.hostname, 'fbcdn.net') || hostAllowed(u.hostname, 'mapillary.com')))) return res.status(400).send('host not allowed');
    let e = imgCache.get(u.href);
    if (!e) {
      const resp = await fetch(u, { signal: AbortSignal.timeout(8000), redirect: 'error' });
      if (!resp.ok) return res.status(502).send('upstream error');
      const type = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) return res.status(415).send('unsupported image type');
      const len = Number(resp.headers.get('content-length') || 0);
      if (len > 5_000_000) return res.status(413).send('image too large');
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length > 5_000_000) return res.status(413).send('image too large');
      e = { type, buf };
      imgCache.set(u.href, e);
      if (imgCache.size > 120) imgCache.delete(imgCache.keys().next().value);
    }
    res.set({ 'Content-Type': e.type, 'Cache-Control': 'public, max-age=86400' }).send(e.buf);
  } catch { res.status(400).send('bad url'); }
});

// ---------- nearby place names (OpenStreetMap) so NPCs know where they are ----------
const placeCache = new Map();
app.get('/api/places', async (req, res) => {
  const lat = parseFloat(req.query.lat), lon = parseFloat(req.query.lon);
  if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({});
  if (limited('pl' + req.ip, 30)) return res.json({ street: '', places: [] });
  const key = lat.toFixed(3) + ',' + lon.toFixed(3);
  if (placeCache.has(key)) return res.json(placeCache.get(key));
  const q = `[out:json][timeout:10];(nwr(around:150,${lat},${lon})[name][amenity];nwr(around:150,${lat},${lon})[name][shop];way(around:50,${lat},${lon})[highway][name];);out tags 40;`;
  try {
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'streetworld/0.3' },
      body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(12000),
    });
    const j = await resp.json();
    const els = j.elements || [];
    const street = els.find((e) => e.tags?.highway)?.tags.name || '';
    const places = [...new Set(els.filter((e) => !e.tags.highway).map((e) => e.tags.name))].slice(0, 8);
    const out = { street, places };
    placeCache.set(key, out);
    if (placeCache.size > 300) placeCache.delete(placeCache.keys().next().value);
    res.json(out);
  } catch { res.json({ street: '', places: [] }); }
});

// ---------- sourced, fictionalized story missions ----------
const MISSION_FILE = path.join(__dirname, 'content', 'mission-stories.json');
const missionCatalog = readJson(MISSION_FILE, []);
app.get('/api/missions', (req, res) => {
  if (limited('missions:' + req.ip, 30)) return res.status(429).json({ error: 'slow down' });
  res.json({ version: 1, missions: missionCatalog.map(({ id, title, category, summary, inspiration, source, sourceLabel, objectives, reward, estimatedMinutes }) => ({ id, title, category, summary, inspiration, source, sourceLabel, objectives, reward, estimatedMinutes })) });
});

// ---------- faces: submit -> moderate -> appear on friendly VIP NPCs ----------
const FACES_DB = path.join(DATA_DIR, 'faces.json');
let facesDb = readJson(FACES_DB, []);
const saveFaces = () => fs.writeFileSync(FACES_DB, JSON.stringify(facesDb, null, 1));
const isAdmin = (req) => ADMIN_KEY && req.get('x-admin-key') === ADMIN_KEY;

app.get('/api/faces', (_req, res) => {
  const pub = path.join(__dirname, 'public', 'faces');
  const own = fs.existsSync(pub) ? fs.readdirSync(pub).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => '/faces/' + f) : [];
  const ok = facesDb.filter((f) => f.status === 'approved').map((f) => '/faces-approved/' + f.file);
  res.json({ faces: [...own, ...ok] });
});
app.post('/api/faces/submit', jsonBig, (req, res) => {
  if (!ADMIN_KEY) return res.status(503).json({ error: 'Face uploads are not enabled on this server.' });
  if (limited('fs' + req.ip, 5, 3_600_000)) return res.status(429).json({ error: 'Too many uploads. Try later.' });
  const { image, name, consent, adult } = req.body || {};
  if (consent !== true || adult !== true) return res.status(400).json({ error: 'You must confirm this is your own face and that you are 18+.' });
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(image || ''));
  if (!m) return res.status(400).json({ error: 'Send a PNG, JPEG or WEBP image.' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 300_000) return res.status(400).json({ error: 'Image too big (max 300 KB).' });
  const id = crypto.randomBytes(8).toString('hex');
  const file = id + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
  fs.writeFileSync(path.join(DATA_DIR, 'faces_pending', file), buf);
  facesDb.push({ id, file, name: clean(name, 30) || 'Anonymous', status: 'pending', ts: Date.now() });
  saveFaces();
  res.json({ ok: true, message: 'Submitted. It appears after a human approves it.' });
});
app.get('/api/admin/faces', (req, res) => (isAdmin(req) ? res.json({ faces: facesDb }) : res.status(401).json({ error: 'bad key' })));
app.get('/api/admin/faces/:id/img', (req, res) => {
  if (!isAdmin(req)) return res.status(401).end();
  if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(400).end();
  const f = facesDb.find((x) => x.id === req.params.id);
  if (!f) return res.status(404).end();
  res.sendFile(path.join(DATA_DIR, f.status === 'approved' ? 'faces_ok' : 'faces_pending', f.file));
});
app.post('/api/admin/faces/:id', jsonSmall, (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'bad key' });
  const f = facesDb.find((x) => x.id === req.params.id);
  if (!f) return res.status(404).json({ error: 'not found' });
  const action = req.body?.action;
  const from = path.join(DATA_DIR, f.status === 'approved' ? 'faces_ok' : 'faces_pending', f.file);
  if (action === 'approve' && f.status !== 'approved') { fs.renameSync(from, path.join(DATA_DIR, 'faces_ok', f.file)); f.status = 'approved'; }
  else if (action === 'reject' || action === 'remove') { fs.rmSync(from, { force: true }); facesDb = facesDb.filter((x) => x.id !== f.id); }
  else return res.status(400).json({ error: 'bad action' });
  saveFaces();
  res.json({ ok: true });
});

// ---------- NPC chat ----------
app.post('/api/npc/chat', jsonSmall, async (req, res) => {
  const b = req.body || {};
  const name = clean(b.npc?.name, 40) || 'Stranger';
  const persona = clean(b.npc?.persona, 120) || 'a local';
  const ctx = b.ctx || {};
  const text = String(b.message || '').slice(0, 300);
  if (!text) return res.status(400).json({ error: 'empty' });
  if (limited('chat' + req.ip, 12)) return res.json({ reply: "I'm busy right now, try again in a minute." });
  if (!ANTHROPIC_API_KEY) {
    const canned = ['Nice day for it.', "Don't know much, I'm just passing through.", 'You new around here?', 'Careful out there.'];
    return res.json({ reply: canned[Math.floor(Math.random() * canned.length)] });
  }
  const msgs = (Array.isArray(b.history) ? b.history : []).slice(-6)
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 300) }));
  msgs.push({ role: 'user', content: text });
  const world = [
    ctx.street && `You are on ${clean(ctx.street, 60)}.`,
    Array.isArray(ctx.places) && ctx.places.length && `Nearby places: ${ctx.places.slice(0, 8).map((p) => clean(p, 40)).join(', ')}.`,
    ctx.wanted > 0 && `The player is wanted by police (level ${Number(ctx.wanted) | 0}); you have heard shots nearby.`,
    ctx.mission && `The player is working on: ${clean(ctx.mission, 80)}.`,
  ].filter(Boolean).join(' ');
  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        model: ANTHROPIC_MODEL, max_tokens: 200,
        system: `You are ${name}, ${persona}, in a game world made from real street photos of ${START.name.split(',').pop().trim() || 'a town'}. ${world} Stay in character, use local flavour (Cape Breton / Maritime Canada) when it fits, reply in 1-2 short sentences. Never mention being an AI. Do not give real-world private information about real people.`,
        messages: msgs,
      }),
    });
    const data = await resp.json();
    res.json({ reply: data?.content?.map((c) => c.text || '').join('').trim() || '...' });
  } catch { res.json({ reply: '...' }); }
});

// ---------- shared world (explored cells) + multiplayer ----------
const CELL = 0.0005;
const WORLD_FILE = path.join(DATA_DIR, 'world.json');
const cells = new Map(Object.entries(readJson(WORLD_FILE, {})));
let dirty = false;
const cellKey = (lat, lon) => `${Math.round(lat / CELL)},${Math.round(lon / CELL)}`;
setInterval(() => { if (dirty) { const tmp = WORLD_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(cells))); fs.renameSync(tmp, WORLD_FILE); dirty = false; } }, 30_000).unref();

app.get('/api/world', (req, res) => {
  let south, west, north, east;
  if (req.query.s !== undefined) {
    south = Number(req.query.s); west = Number(req.query.w); north = Number(req.query.n); east = Number(req.query.e);
    if (![south, west, north, east].every(Number.isFinite) || north <= south || east <= west || north - south > 0.35 || east - west > 0.35) return res.status(400).json({ error: 'invalid map bounds', total: cells.size, cells: [] });
  } else {
    const lat = Number(req.query.lat), lon = Number(req.query.lon), r = Math.min(Number(req.query.r) || 0.004, 0.02);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return res.status(400).json({ error: 'valid lat/lon required', total: cells.size, cells: [] });
    south = lat - r; north = lat + r; west = lon - r; east = lon + r;
  }
  const out = [];
  for (const k of cells.keys()) {
    const [ix, iy] = k.split(',').map(Number), lat = ix * CELL, lon = iy * CELL;
    if (lat >= south && lat <= north && lon >= west && lon <= east) out.push([ix, iy]);
    if (out.length >= 5000) break;
  }
  res.json({ total: cells.size, cells: out });
});
app.get('/api/coverage', (_req, res) => {
  res.json(readJson(path.join(DATA_DIR, 'coverage.json'), { tile: 0.002, tiles: [], hotspots: [], generated: null }));
});

const server = http.createServer(app);
server.headersTimeout = 15_000;
server.requestTimeout = 20_000;
server.keepAliveTimeout = 5_000;
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
const players = new Map();
const socketCounts = new Map();
server.on('upgrade', (req, socket, head) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname !== '/ws') { socket.destroy(); return; }
  const origin = req.headers.origin;
  if (origin) {
    try { if (new URL(origin).host !== req.headers.host) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; } }
    catch { socket.destroy(); return; }
  }
  const ip = req.socket.remoteAddress || 'unknown';
  if ((socketCounts.get(ip) || 0) >= 4 || players.size >= 100) { socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => { ws.clientIp = ip; wss.emit('connection', ws, req); });
});
let nextId = 1;
const broadcast = (obj) => { const s = JSON.stringify(obj); for (const c of wss.clients) if (c.readyState === 1) c.send(s); };

wss.on('connection', (ws) => {
  const ip = ws.clientIp || 'unknown'; socketCounts.set(ip, (socketCounts.get(ip) || 0) + 1);
  const id = nextId++;
  const p = { id, name: 'Player' + id, lat: 0, lon: 0, h: 0, car: false, ts: 0 };
  players.set(id, p);
  ws.send(JSON.stringify({ t: 'welcome', id }));
  let lastChat = 0;
  let lastPos = 0, lastExplore = 0;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return;
    if (m.t === 'hello') p.name = clean(m.name, 16) || p.name;
    else if (m.t === 'pos' && Date.now() - lastPos >= 200 && Number.isFinite(m.lat) && Number.isFinite(m.lon) && Math.abs(m.lat) <= 85 && Math.abs(m.lon) <= 180 && Number.isFinite(m.h)) {
      lastPos = Date.now(); p.lat = m.lat; p.lon = m.lon; p.h = Math.max(-360, Math.min(360, m.h)); p.car = m.car === true; p.ts = Date.now();
    }
    else if (m.t === 'chat' && Date.now() - lastChat > 1200) { lastChat = Date.now(); const text = clean(m.text, 160); if (text) broadcast({ t: 'chat', from: p.name, text }); }
    else if (m.t === 'explore' && Date.now() - lastExplore > 1500 && Number.isFinite(m.lat) && Number.isFinite(m.lon) && Math.abs(m.lat) <= 85 && Math.abs(m.lon) <= 180) {
      lastExplore = Date.now();
      if (p.ts && Math.hypot((m.lat - p.lat) * 111_000, (m.lon - p.lon) * 111_000 * Math.cos(p.lat * Math.PI / 180)) < 120) { const k = cellKey(m.lat, m.lon); if (!cells.has(k) && cells.size >= 100_000) return; cells.set(k, Math.min(1000, (cells.get(k) || 0) + 1)); dirty = true; }
    }
  });
  ws.on('close', () => { players.delete(id); const n = (socketCounts.get(ip) || 1) - 1; if (n > 0) socketCounts.set(ip, n); else socketCounts.delete(ip); });
  ws.on('error', () => {});
});
setInterval(() => {
  const list = [...players.values()].filter((p) => Date.now() - p.ts < 5000).map(({ id, name, lat, lon, h, car }) => ({ id, name, lat, lon, h, car }));
  broadcast({ t: 'players', list, online: players.size, explored: cells.size });
}, 250).unref();

server.listen(PORT, () => console.log(`Streetworld v0.5 on http://localhost:${PORT}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  try { fs.writeFileSync(WORLD_FILE, JSON.stringify(Object.fromEntries(cells))); } catch (err) { console.error('World save failed:', err.message); }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
});
