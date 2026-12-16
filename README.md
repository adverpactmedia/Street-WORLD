# STREETWORLD 0.6.0

A browser-based, first-person geospatial crime-sandbox prototype. It renders a lightweight 3D street environment from OpenStreetMap road/building geometry, uses geographic coordinates for continuous movement, Three.js for the scene, and a small Node.js server for world data and lightweight multiplayer presence. Street-level imagery is optional reference material, not the movement system.

This repository is an early playable prototype, not a finished GTA-scale digital twin. It now has continuous geographic movement and a lightweight 3D reconstruction, but it does not yet provide a full city simulation, persistent accounts, server-authoritative combat/economy, advanced vehicle physics, or cheat-proof multiplayer. Vehicles, NPCs, combat, rewards and most player progress are prototype/client-side systems. Read [LIMITATIONS.md](LIMITATIONS.md) before public deployment.

## What is included

- Continuous geographic movement through a lightweight 3D street scene built from OpenStreetMap roads and building footprints.
- Optional Mapillary imagery retrieval for locations where a token and coverage are available; imagery does not drive movement.
- Full-screen OpenStreetMap map with explored-cell and optional photo-coverage overlays.
- World-map fast travel to a selected geographic location; the 3D area reloads around the destination.
- Civilian, police and military low-poly 3D vehicles with enter/exit, theft consequences, keyboard steering, and continuous driving.
- NPC interactions, simple combat, weapons, health, wanted level and a small in-game shop.
- Sourced, fictionalized community-response and modern crime-story waypoint missions (cybercrime, homicide investigation, organized-crime investigation and a fictional heist storyline).
- Lightweight WebSocket player presence and global chat (single server instance).
- Optional AI NPC dialogue; canned replies work without an AI key.
- Setup wizard, diagnostics, automated tests, smoke test, Dockerfile and Render blueprint.

## External data

No API key is required for the 3D world. The server retrieves nearby road/building geometry from the public OpenStreetMap Overpass service. Optional:

1. Optional: create a Mapillary developer access token: <https://www.mapillary.com/dashboard/developers>
2. Put it in `.env` as `MAPILLARY_TOKEN=...`.

Optional:

- `ANTHROPIC_API_KEY`: enables generated NPC dialogue. Leave blank to use built-in fallback dialogue. This is not required to play.
- `ADMIN_KEY`: enables player face submissions and the moderation endpoints. Leave blank to keep uploads disabled. Do not enable this on a public server unless you intend to moderate and retain submitted images.

OpenStreetMap tiles, Leaflet and Three.js are loaded from public CDNs, so the browser needs internet access. The app does not require a Google Maps key.

## Local setup

Requirements: Node.js 20 or newer and npm.

```bash
unzip streetworld-v0.6.0.zip
cd streetworld
npm ci
npm run setup
npm run doctor
npm test
npm run smoke
npm start
```

Open <http://localhost:3000>.

The setup wizard asks for an optional Mapillary token, optional Anthropic key and start coordinates. The 3D world does not require a Mapillary token. The default start is downtown Sydney, Nova Scotia. You can also override the starting point in the URL:

```text
http://localhost:3000/?lat=46.1375&lon=-60.1903
```

The optional coverage scan counts photo metadata around the configured start location; it does not download or store the photos:

```bash
npm run setup -- --yes --scan 1
```

## Controls

- Click the game view to capture the mouse; mouse movement looks around.
- W/S or arrow keys: move continuously through the world.
- Shift: run. A/D or left/right arrows: steer/turn.
- F: enter/exit any visible unoccupied vehicle within 45 metres.
- M or WORLD MAP: open/close the map.
- Click a mapped location: fast travel to that geographic location.
- Mouse click: fire; R: reload; 1/2/3: select weapon.
- E: interact; H: horn; Q: move to another nearby block.
- Enter: global chat.
- Touch devices: on-screen movement and action buttons.

Movement is continuous in geographic coordinates. Walking is 2.8 m/s, running is 4.6 m/s, and driving is 22 m/s (about 79 km/h). Vehicles are simplified low-poly models; road collision, traffic rules, advanced physics, and server-authoritative vehicle state are not yet implemented. The OSM scene is a lightweight local reconstruction, not a complete photorealistic city.

## Deploy to GitHub and Render

1. Create a new empty GitHub repository.
2. Extract this project and push the contents of the `streetworld` folder to the repository root.
3. In Render, choose **New + → Blueprint**, connect the repository and apply `render.yaml`.
4. Optionally add `MAPILLARY_TOKEN` as a secret value to enable photo references; it is not required for the 3D world.
5. Deploy and open the generated service URL.

The Render blueprint is configured for a free disposable test service. Free instances may sleep and their local filesystem is ephemeral. This build stores exploration cells and optional face metadata in local JSON files; do not expect durable data after an instance replacement/restart. It is configured for one server instance because player presence is in memory. For durable public operation, add persistent storage or a database and keep a single instance until multiplayer state is externalized.

### Docker

```bash
docker build -t streetworld .
docker run --rm -p 3000:3000 --env-file .env -v streetworld-data:/app/data streetworld
```

## Verification

```bash
npm ci
npm run doctor
npm test
npm run smoke
```

- `doctor` checks runtime files and dependencies, and validates the optional Mapillary token when configured.
- `test` runs the repository's automated tests.
- `smoke` starts the HTTP server and checks its health, world, coverage, mission and frontend endpoints.

A successful smoke test does not verify browser rendering, Mapillary coverage at your chosen location, live multiplayer across different networks, or production security. Test those manually before sharing the URL.

## Story sources

Mission arcs are fictional composites inspired by cited public community-response accounts. They do not reproduce named victims or assign criminal blame. Source links are exposed in the mission UI and catalog:

- Civilian Review and Complaints Commission: RCMP response to the 2013 High River flood.
- Canadian Red Cross: Fort McMurray evacuation volunteer account.
- Mennonite Disaster Service: Constance Bay flood recovery.

See `content/mission-stories.json` for exact source labels, URLs and mission objectives. Crime missions are fictional composites based on public reporting; their current implementation is waypoint/objective progression, not bespoke heist, drug-market, homicide-evidence or hacking gameplay.

## License and third-party data

The project code is provided under the MIT License (see `LICENSE`). Mapillary imagery remains subject to Mapillary's applicable terms and attribution requirements. OpenStreetMap data is © OpenStreetMap contributors and is subject to the ODbL. Respect each provider's usage, attribution, caching and rate-limit requirements; do not bulk-download imagery.
