// Interactive OpenStreetMap world view. Coverage and explored cells are overlays;
// fast travel only succeeds when the destination has a nearby playable Mapillary image.
export class WorldMap {
  constructor(el, { info, travel }) { this.el = el; this.info = info; this.travel = travel; this.map = null; this.timer = null; this.coverage = null; }
  open() {
    this.el.hidden = false;
    if (!this.map) this.init();
    if (!this.map) return;
    const p = this.info().player;
    this.map.setView([p.lat, p.lon], Math.max(this.map.getZoom(), 15));
    requestAnimationFrame(() => { this.map.invalidateSize(); this.reload(); this.update(); });
    clearInterval(this.timer); this.timer = setInterval(() => this.update(), 1000);
  }
  close() { this.el.hidden = true; clearInterval(this.timer); this.timer = null; }
  init() {
    if (!window.L) { this.el.textContent = 'The map library could not load. Check your internet connection.'; return; }
    const L = window.L;
    const box = document.createElement('div'); box.className = 'worldmap-canvas'; this.el.append(box);
    this.map = L.map(box, { preferCanvas: true, zoomControl: true }).setView([0, 0], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(this.map);
    this.explored = L.layerGroup().addTo(this.map); this.coverageLayer = L.layerGroup().addTo(this.map); this.markers = L.layerGroup().addTo(this.map);
    const close = document.createElement('button'); close.className = 'worldmap-close'; close.textContent = 'Close map  [M]'; close.onclick = () => this.close(); this.el.append(close);
    const legend = document.createElement('div'); legend.className = 'worldmap-legend';
    legend.innerHTML = '<b>WORLD MAP</b><br><span style="color:#48a9e8">■</span> photo coverage &nbsp; <span style="color:#35c978">■</span> explored<br>▲ You &nbsp; ● players &nbsp; 🚘 vehicles<br><small>Click a location to attempt fast travel.</small>';
    this.el.append(legend);
    this.map.on('moveend', () => this.reload());
    this.map.on('click', (e) => this.destinationPopup(e.latlng));
  }
  async reload() {
    if (!this.map) return;
    const b = this.map.getBounds();
    try {
      const r = await fetch(`/api/world?s=${b.getSouth()}&w=${b.getWest()}&n=${b.getNorth()}&e=${b.getEast()}`);
      if (r.ok) { const j = await r.json(); this.explored.clearLayers(); const cell = 0.0005;
        for (const [x, y] of j.cells || []) window.L.rectangle([[x * cell - cell / 2, y * cell - cell / 2], [x * cell + cell / 2, y * cell + cell / 2]], { stroke: false, fillColor: '#35c978', fillOpacity: .48, interactive: false }).addTo(this.explored);
      }
    } catch {}
    if (!this.coverage) {
      try { const r = await fetch('/api/coverage'); if (r.ok) this.coverage = await r.json(); } catch {}
    }
    if (this.coverage?.tiles) {
      this.coverageLayer.clearLayers(); const tile = this.coverage.tile || .002;
      for (const [x, y, pano, flat] of this.coverage.tiles) {
        const lat = x * tile, lon = y * tile, count = pano * 2 + flat;
        if (lat < b.getSouth() - tile || lat > b.getNorth() || lon < b.getWest() - tile || lon > b.getEast()) continue;
        window.L.rectangle([[lat, lon], [lat + tile, lon + tile]], { stroke: false, fillColor: '#48a9e8', fillOpacity: Math.min(.62, .12 + count / 300), interactive: false }).addTo(this.coverageLayer);
      }
    }
  }
  update() {
    if (!this.map || this.el.hidden) return;
    const L = window.L, i = this.info(); this.markers.clearLayers();
    const marker = (p, color, label, radius = 6) => { if (Number.isFinite(p.lat) && Number.isFinite(p.lon)) L.circleMarker([p.lat, p.lon], { radius, color: '#fff', weight: 1, fillColor: color, fillOpacity: 1 }).bindTooltip(label).addTo(this.markers); };
    marker(i.player, '#fff', 'You', 8);
    for (const p of i.others || []) marker(p, '#35c978', p.name || 'Player');
    for (const c of i.cars || []) marker(c, c.type === 'police' ? '#397dff' : c.type === 'military' ? '#78934b' : '#b8b8b8', `${c.type} vehicle${c.stolen ? ' · stolen' : ''}`, 5);
    if (i.target) marker(i.target, '#ffc43d', 'Mission destination', 8);
    if (this.coverage?.hotspots) for (const s of this.coverage.hotspots.slice(0, 12)) L.circleMarker([s.lat, s.lon], { radius: 5, color: '#fff', fillColor: '#ffc43d', fillOpacity: 1 }).bindTooltip(`Photo hotspot · ${s.pano} panoramas`).addTo(this.markers);
  }
  destinationPopup(ll) {
    const L = window.L, root = document.createElement('div');
    const label = document.createElement('div'); label.textContent = `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`; label.style.marginBottom = '8px'; root.append(label);
    const button = document.createElement('button'); button.textContent = 'Fast travel here';
    button.onclick = async () => { button.disabled = true; button.textContent = 'Finding playable street photos…';
      const ok = await this.travel(ll.lat, ll.lng);
      if (ok) { this.close(); this.map.closePopup(); }
      else { button.disabled = false; button.textContent = 'No nearby playable photos — choose another spot'; }
    };
    root.append(button); L.popup().setLatLng(ll).setContent(root).openOn(this.map);
  }
}
