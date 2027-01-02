// Exact 2D circle-versus-building-footprint collision helpers.
export function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.z > point.z) !== (b.z > point.z)) {
      const crossingX = (b.x - a.x) * (point.z - a.z) / (b.z - a.z) + a.x;
      if (point.x < crossingX) inside = !inside;
    }
  }
  return inside;
}

export function distanceToSegment(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared
    ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared))
    : 0;
  return Math.hypot(point.x - (a.x + t * dx), point.z - (a.z + t * dz));
}

export function distanceToRing(point, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(point, ring[i], ring[(i + 1) % ring.length]));
  }
  return best;
}

export function circleIntersectsFootprint(point, radius, outer, holes = []) {
  if (!outer || outer.length < 3 || !Number.isFinite(radius) || radius < 0) return false;
  const insideOuter = pointInRing(point, outer);
  const outerDistance = distanceToRing(point, outer);
  if (!insideOuter && outerDistance > radius) return false;

  // A courtyard/void remains traversable unless the player's circle touches its wall.
  for (const hole of holes) {
    if (hole?.length >= 3 && pointInRing(point, hole)) {
      return distanceToRing(point, hole) <= radius;
    }
  }
  return true;
}
