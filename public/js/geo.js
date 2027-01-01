export const rad = (d) => (d * Math.PI) / 180;
export const CELL = 0.0005;
export const toLocal = (lat, lon, lat0, lon0) => ({ x: (lon - lon0) * 111320 * Math.cos(rad(lat0)), z: -(lat - lat0) * 110540 });
export const fromLocal = (x, z, lat0, lon0) => ({ lat: lat0 - z / 110540, lon: lon0 + x / (111320 * Math.cos(rad(lat0))) });
export const distM = (a, b) => { const p = toLocal(b.lat, b.lon, a.lat, a.lon); return Math.hypot(p.x, p.z); };
export const bearing = (a, b) => { const p = toLocal(b.lat, b.lon, a.lat, a.lon); return ((Math.atan2(p.x, -p.z) * 180) / Math.PI + 360) % 360; };
export const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
export const offsetBy = (lat, lon, brg, m) => fromLocal(Math.sin(rad(brg)) * m, -Math.cos(rad(brg)) * m, lat, lon);
export const cellKey = (lat, lon) => `${Math.round(lat / CELL)},${Math.round(lon / CELL)}`;
