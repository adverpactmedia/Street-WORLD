# Whitney Pier vehicle asset register

## Purpose and limits

Target world: Whitney Pier, Sydney, Cape Breton, Nova Scotia. This register distinguishes (a) vehicles with plausible regional relevance, (b) actual model-year vehicle references, and (c) downloadable game assets with verified redistribution licences.

Canadian new-vehicle sales are a useful fleet-composition prior, not proof of the vehicles registered or driven in Whitney Pier. No public Whitney Pier vehicle-registration-by-model dataset has been verified in this task. Do not claim local prevalence from national sales.

## Regional vehicle reference shortlist

Use these real models as visual/reference targets for body class, proportions, model years, paint, trim and fleet mix. The 2024 Canadian sales table supports the national relevance of these categories/models, not local registration counts:

- Ford F-Series (F-150 and Super Duty classes)
- Toyota RAV4
- GMC Sierra
- Ram Pickup
- Honda CR-V
- Chevrolet Silverado
- Nissan Rogue
- Honda Civic
- Ford Escape
- Hyundai Kona

Source: CADA 2024 Year in Review, based on DesRosiers Automotive Consultants / CVMA / GAC data: https://cada.ca/common/Uploaded%20files/MemberResources/YearInReview/2024CADAYearInReview.pdf (vehicle sales summary); The Car Guide summary: https://www.guideautoweb.com/en/articles/77027/top-10-best-selling-vehicles-in-canada-in-2024/

These are reference targets only. Exact OEM models, badges, logos, distinctive trade dress and branded trim require rights review. Where no suitable licensed OEM model exists, create original, unbranded vehicles with realistic dimensions and a recognizably correct class silhouette rather than copying protected design details.

## Downloadable asset sources assessed

### CC0 sources

- Mint realistic vehicle catalogue: https://mint.gg/free-realistic-3d-car-models
  - Site describes 48 realistic CC0 1.0 GLB vehicle models, including sedans/SUVs, with examples around 19k triangles and ~2 MB. Check each model page, embedded textures, dimensions, mesh pivots and the CC0 file before importing.
- Mint street vehicle catalogue: https://mint.gg/free-3d-street-vehicle-models
  - Site describes CC0 GLB road vehicles with PBR paint/glass/chrome/tyre materials. Catalogue breadth is useful, but individual models still need inspection for visual fidelity and licence provenance.
- Vehicle Collection HD: https://3dassets.dev/packs/transport-collection-hd
  - CC0 1.0 collection; contains varied transport assets. The listed grand touring coupe is around 9.6k triangles. Suitable for prototypes/traffic only after visual inspection; do not assume AAA fidelity.
- Kenney vehicle assets are CC0 but commonly stylized/low-poly; not suitable as hero vehicles for the photoreal target without substantial remodelling.

### CC-BY / attribution sources

- Sketchfab downloadable models can be CC0 or CC-BY and other licences. Filter by licence and inspect the exact model page. CC-BY requires attribution and may be combined with restrictions that make commercial use or modification unavailable. Sketchfab's own developer guidance says attribution must be exposed in-app for downloaded CC models: https://sketchfab.com/developers/download-api/guidelines
- Do not import a model marked NC, ND, or with unclear rights into the distributable game.
- Blendkit's Royalty Free licence permits commercial derivative use but does not permit re-selling the asset as a standalone model or asset pack; CC0 assets are more suitable for a redistributable game bundle. Licence reference: https://www.blendkit.com/docs/licenses/

## Acquisition acceptance checklist

No car model is accepted until all checks pass:

1. Exact asset page and author recorded.
2. Licence file/page archived and compatible with modification, commercial distribution and embedding in a game.
3. GLB/GLTF opens in Blender and Three.js.
4. Real-world scale/dimensions recorded; wheels, glass, lights and interior separated.
5. Wheel pivot and steering axes verified; suspension/door pivots present or added.
6. PBR textures are present and correctly assigned.
7. Geometry cleaned, normals/tangents fixed, collision proxy created.
8. LOD0/LOD1/LOD2 generated; texture resolution and memory budgets recorded.
9. Attribution metadata stored in the asset manifest and in-game credits where required.
10. Model is tested on Android; high-detail asset must not be used for every distant traffic vehicle.

## Priority vehicle classes for Whitney Pier

1. Contemporary full-size pickup (F-150/Sierra/Ram/Silverado class).
2. Compact/midsize crossover (RAV4/CR-V/Rogue/Escape class).
3. Passenger sedan/hatchback (Civic/Corolla class).
4. Work vans and commercial vehicles.
5. Police, ambulance, fire and municipal fleet vehicles.
6. Older vehicles for background variety, based on dated local photographic evidence.

## Reconstruction from images/video

For exact local vehicles visible in KartaView or user-provided footage, use the imagery as reference only unless the source licence explicitly allows extraction and derivative 3D assets. A single photo does not reveal hidden sides or exact dimensions. Multi-view capture, scale reference, and clean retopology are required. Do not scrape OEM marketing images or convert copyrighted vehicle photographs into distributable 3D models without permission.

## Current integration status

No downloaded car binaries have yet been committed by this register. This document is a sourced acquisition plan. Before integration, acquire the actual CC0 model files, inspect them, store them under a versioned asset path (for example `public/assets/vehicles/<asset-id>/`), and add machine-readable licence/attribution metadata. Never claim a vehicle is integrated until the GLB loads in the running game.
