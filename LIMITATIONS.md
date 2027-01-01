# Prototype limitations and deployment safety

Streetworld 0.5.0 is intended for local exploration and controlled playtesting. It is not ready for a public competitive or monetized launch.

## Known limitations

- No player accounts, password authentication, durable sessions or account recovery.
- WebSocket presence is in-memory and is not shared across multiple server instances.
- Clients supply their own coordinates; movement, combat, vehicle entry/theft, mission completion, rewards and inventory are not server-authoritative.
- Client-side localStorage is not a trusted save system and can be edited by players.
- No robust anti-cheat, moderation workflow, abuse reporting or ban system.
- No durable relational database, backup/restore workflow or data-retention policy.
- The 3D world is a lightweight local reconstruction from OpenStreetMap road and building geometry, not a photorealistic continuous city. Overpass availability, OSM completeness and geometry quality vary by location.
- NPCs, traffic, vehicle classes and missions are simplified prototype systems; vehicle motion is continuous but has no full collision/traffic simulation; military vehicles are fictionalized game props. Crime-themed story missions currently use waypoint/objective progression; bespoke bank-heist, drug-market, homicide-investigation and hacking minigames are not yet implemented.
- The default Render blueprint uses ephemeral storage and one instance. Do not use it for persistent player progression.
- External CDN availability is required for the browser's Leaflet and Three.js assets.

## Before a public launch

1. Add authenticated player identities and secure sessions.
2. Move player state, inventory, money, vehicles, mission state and faction state to a database.
3. Make the server authoritative for movement validation, interactions, combat, mission completion and rewards.
4. Add anti-cheat controls, moderation, rate-limit monitoring and abuse reporting.
5. Add backups, retention/deletion controls, privacy disclosures and consent handling.
6. Review all external data/image licenses, provider rate limits and attribution requirements.
7. Run dependency scanning, security testing, load testing and browser/device QA.

## Face submissions

Face uploads are disabled when `ADMIN_KEY` is blank. Enabling uploads creates obligations around consent, moderation, access control, deletion and retention. Do not enable this feature for public play unless those processes are in place.
