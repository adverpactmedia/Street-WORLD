import * as THREE from 'three';
import { rad, toLocal, distM } from './geo.js';

const ROAD_WIDTH = {
  motorway: 13, trunk: 11, primary: 9, secondary: 8,
  tertiary: 7, residential: 6, unclassified: 5.5,
  service: 4, living_street: 4,
};

export class World3D {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.origin = null;
    this.roads = [];
    this.blockers = [];
    this.loading = false;
    this.lastError = '';
    this.lastLoad = 0;
    this.materials = {
      ground: new THREE.MeshStandardMaterial({ color: 0x52624c, roughness: 1 }),
      road: new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 1 }),
      roadEdge: new THREE.MeshStandardMaterial({ color: 0xb7b09a, roughness: 1 }),
      building: new THREE.MeshStandardMaterial({ color: 0x777b80, roughness: 0.92 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x42474c, roughness: 1 }),
    };
  }

  clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    this.roads = [];
    this.blockers = [];
  }

  async load(lat, lon, force = false) {
    if (this.loading) return false;
    if (!force && this.origin && distM(this.origin, { lat, lon }) < 100) return true;
    if (!force && Date.now() - this.lastLoad < 8000) return false;
    this.loading = true;
    this.lastLoad = Date.now();
    try {
      const r = await fetch(`/api/roads?lat=${lat}&lon=${lon}&r=0.0035`);
      if (!r.ok) throw new Error(`road data unavailable (${r.status})`);
      const data = await r.json();
      this.build(data, lat, lon);
      this.lastError = '';
      return true;
    } catch (e) {
      this.lastError = e.message || 'road data unavailable';
      this.build({ roads: [], buildings: [] }, lat, lon);
      return false;
    } finally {
      this.loading = false;
    }
  }

  build(data, lat, lon) {
    this.clear();
    this.origin = { lat, lon };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), this.materials.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2.4;
    this.group.add(ground);

    const roadVertices = [], roadIndices = [];
    for (const way of (data.roads || [])) {
      const pts = way.geometry || [];
      const width = ROAD_WIDTH[way.highway] || 5.5;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const pa = toLocal(a.lat, a.lon, lat, lon), pb = toLocal(b.lat, b.lon, lat, lon);
        const dx = pb.x - pa.x, dz = pb.z - pa.z, length = Math.hypot(dx, dz);
        if (length < 0.5 || length > 250) continue;
        const nx = (-dz / length) * width / 2, nz = (dx / length) * width / 2;
        const base = roadVertices.length / 3, y = -2.28;
        roadVertices.push(pa.x + nx, y, pa.z + nz, pa.x - nx, y, pa.z - nz,
          pb.x - nx, y, pb.z - nz, pb.x + nx, y, pb.z + nz);
        roadIndices.push(base, base + 2, base + 1, base, base + 3, base + 2);
        this.roads.push({ a, b, width, highway: way.highway });
      }
    }
    // Keep the scene usable if the free OSM endpoint is temporarily unavailable.
    if (!roadIndices.length) {
      const fallback = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 700), this.materials.road);
      fallback.position.set(0, -2.28, 0); this.group.add(fallback);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(700, 0.12, 7), this.materials.road);
      cross.position.set(0, -2.28, 0); this.group.add(cross);
    } else {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(roadVertices, 3));
      geometry.setIndex(roadIndices); geometry.computeVertexNormals();
      this.group.add(new THREE.Mesh(geometry, this.materials.road));
    }

    for (const way of (data.buildings || []).slice(0, 350)) {
      const pts = way.geometry || [];
      if (pts.length < 4) continue;
      const local = pts.map((p) => toLocal(p.lat, p.lon, lat, lon));
      const xs = local.map((p) => p.x), zs = local.map((p) => p.z);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const width = maxX - minX, depth = maxZ - minZ;
      if (width < 2 || depth < 2 || width > 90 || depth > 90) continue;
      const levels = Math.max(1, Math.min(12, Number(way.levels) || 2));
      const height = Math.max(4, Math.min(42, Number(way.height) || levels * 3.2));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), this.materials.building);
      mesh.position.set((minX + maxX) / 2, -2.4 + height / 2, (minZ + maxZ) / 2);
      this.blockers.push({ minX, maxX, minZ, maxZ });
      this.group.add(mesh);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.35, depth + 0.2), this.materials.roof);
      roof.position.set(mesh.position.x, -2.4 + height + 0.17, mesh.position.z);
      this.group.add(roof);
    }
  }



  canOccupy(lat, lon, radius = 0.4) {
    if (!this.origin) return true;
    const p = toLocal(lat, lon, this.origin.lat, this.origin.lon);
    return !this.blockers.some((b) =>
      p.x > b.minX - radius && p.x < b.maxX + radius &&
      p.z > b.minZ - radius && p.z < b.maxZ + radius
    );
  }

  isNearRoad(lat, lon, extra = 7) {
    if (!this.origin || !this.roads.length) return true;
    const p = toLocal(lat, lon, this.origin.lat, this.origin.lon);
    return this.roads.some((r) => {
      const a = toLocal(r.a.lat, r.a.lon, this.origin.lat, this.origin.lon);
      const b = toLocal(r.b.lat, r.b.lon, this.origin.lat, this.origin.lon);
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
      const x = a.x + t * dx, z = a.z + t * dz;
      return Math.hypot(p.x - x, p.z - z) <= r.width / 2 + extra;
    });
  }

  randomRoadRoute(lat, lon, maxDistance = 130) {
    const candidates = this.roads.filter((r) => {
      const mid = { lat: (r.a.lat + r.b.lat) / 2, lon: (r.a.lon + r.b.lon) / 2 };
      return distM({ lat, lon }, mid) < maxDistance && distM(r.a, r.b) > 24;
    });
    if (!candidates.length) return null;
    const road = candidates[Math.floor(Math.random() * candidates.length)];
    return Array.from({ length: 5 }, (_, i) => {
      const t = i / 4;
      return { lat: road.a.lat + (road.b.lat - road.a.lat) * t, lon: road.a.lon + (road.b.lon - road.a.lon) * t };
    });
  }

  update(lat, lon) {
    if (!this.origin) return;
    const p = toLocal(lat, lon, this.origin.lat, this.origin.lon);
    this.group.position.set(-p.x, 0, -p.z);
    if (distM(this.origin, { lat, lon }) > 115) this.load(lat, lon).catch(() => {});
  }
}
