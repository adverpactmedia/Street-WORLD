// OpenStreetMap tag normalization. Values remain source-attributed; estimates are never presented as surveyed.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function parseLengthMetres(value) {
  if (value == null || value === '') return null;
  const text = String(value).trim().toLowerCase().replace(',', '.');
  const match = text.match(/^([0-9]+(?:\.[0-9]+)?)\s*(m|metres?|meters?|ft|feet|')?$/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return match[2] === 'ft' || match[2] === 'feet' || match[2] === "'" ? amount * 0.3048 : amount;
}

export function buildingDimensions(tags = {}) {
  const height = parseLengthMetres(tags.height);
  const roofHeight = parseLengthMetres(tags['roof:height']);
  const rawLevels = Number.parseFloat(tags['building:levels']);
  const levels = Number.isFinite(rawLevels) && rawLevels > 0 ? clamp(rawLevels, 1, 40) : null;
  const base = parseLengthMetres(tags.min_height) || 0;
  const bodyHeight = height ?? (levels ? levels * 3.1 : 6.2);
  return {
    height: clamp(bodyHeight, 3, 120),
    baseHeight: clamp(base, 0, 40),
    roofHeight: roofHeight == null ? null : clamp(roofHeight, 0.5, 30),
    levels,
    heightSource: height != null ? 'osm-height' : levels != null ? 'estimated-from-levels' : 'estimated-default',
  };
}

const ROAD_WIDTH = {
  motorway: 18, motorway_link: 7, trunk: 14, trunk_link: 7,
  primary: 11, primary_link: 7, secondary: 9, secondary_link: 6.5,
  tertiary: 8, tertiary_link: 6, unclassified: 6, residential: 6,
  living_street: 5, service: 4, track: 3.5, pedestrian: 4,
  footway: 1.8, path: 1.5, cycleway: 2, steps: 1.5,
};

export function roadWidthMetres(tags = {}) {
  const explicit = parseLengthMetres(tags.width);
  if (explicit != null) return clamp(explicit, 1, 40);
  const lanes = Number.parseFloat(tags.lanes);
  if (Number.isFinite(lanes) && lanes > 0) return clamp(lanes * 3.2 + 1, 2, 36);
  return ROAD_WIDTH[tags.highway] ?? 5.5;
}

export function validClosedFootprint(points = []) {
  if (points.length < 4) return false;
  const first = points[0], last = points[points.length - 1];
  if (!first || !last || Math.abs(first.lat - last.lat) > 1e-7 || Math.abs(first.lon - last.lon) > 1e-7) return false;
  return points.every(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
}
