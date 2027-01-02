# StreetWORLD development contract — Whitney Pier

This document records the confirmed product direction and the evidence state for the Whitney Pier build. It is a development constraint, not a claim that every item is already implemented.

## Non-negotiable product decisions

1. The original `Victoria Road, Whitney Pier.html` is the protected visual and interaction baseline. `public/index.html` must remain byte-identical to it unless the user explicitly approves a change.
2. Development is additive. Do not replace the baseline with a new renderer, redesign its interface, or remove working features to make the geographic layer fit.
3. Preserve the original baseline scene: road corridor, sidewalks and markings, buildings, GAS+ station, Henry St Pub, mural placeholder/site, welcome signs, overpass, utility poles and sagging wires, vegetation, traffic, pedestrians, driver cab, first-person camera, one-thumb drag controls, time slider, weather control and existing lighting.
4. The product is a continuous 3D free-roam game, not a Street View or panorama walkthrough. Photographs may become registered world textures/evidence, but must not become the movement substrate.
5. Walking, running and driving are distinct movement modes; driving must be faster than walking. Vehicles in the world should be enterable/stealable. Movement must be continuous rather than forward-zoom.
6. Building-footprint collision must respect polygon geometry and courtyard/inner-ring holes. Road movement must not be limited to a fixed photo sequence.
7. The world map, player position and waypoint capability are useful supporting navigation, not a substitute for a rendered 3D world.
8. Mobile browser operation is a first-class requirement. Preserve touch/drag input and avoid unnecessary renderer rewrites or heavy assets without measured need.
9. Do not merge to `main`, deploy, or publish without explicit user approval.

## Current repository roles

- `Victoria Road, Whitney Pier.html`: canonical original scene.
- `public/index.html`: canonical root experience; expected to remain byte-identical to the original scene.
- `public/whitney-pier-digital-twin.html`: additive geographic preview and integration work.
- `public/gameplay.html` and `public/js/main.js`: separate image-led gameplay experiment. Do not use its panorama/photo navigation as the core world renderer.
- `public/js/world3d.js`: reusable geospatial road/building and footprint-collision implementation. It is a separate module and is not automatically integrated into the protected baseline.

## Confirmed geographic evidence and implementation status

| Asset or feature | Evidence state | Rendering/integration state |
|---|---|---|
| OSM street network | Archived snapshot: 262 road ways, 60 unique named roads | Geographic preview builds mapped road geometry |
| OSM buildings | Archived snapshot: 939 closed building footprints | Geographic preview extrudes footprints; absent heights use estimates |
| OSM railways | Archived railway ways include the mapped Sydney Coal Railway crossing | Geographic preview now renders ballast, instanced sleepers and rails; sleeper spacing/rail height are visual estimates |
| Building heights/materials | No mapped building heights or materials in the snapshot | Default height is an estimate, not surveyed |
| Multipolygon building holes | Relations and inner rings are supported in the preview path | Requires visual acceptance against the actual neighbourhood |
| GAS+ and Henry St Pub | OSM-backed anchor features | Geographic landmarks; baseline models remain part of the original scene |
| Mural | Site/building location identified; historical imagery evidence exists | Current artwork is a placeholder; actual mural reconstruction is not integrated |
| NS-28 overpass | Road and railway ways intersect in archived geometry | Deck elevation/clearance unresolved |
| Power poles and lines | OSM feature data is requested | Heights/coverage are estimates; completeness not proven |
| Street-level photographs | Ten overlap images are archived; visual review completed | Camera positions/headings/sequence registration are missing; do not place as textures yet |
| 2018 LiDAR | Nine 1 km LAZ tiles indexed; 177,027,320 points and 0.543 GB estimated from metadata | Tiles/derived rasters not downloaded or processed |
| DEM/DSM/CHM | Six 1 m derived products identified across two sheets | Not integrated; terrain and canopy heights remain unknown |
| Trees | Baseline procedural vegetation exists | No complete surveyed tree inventory; CHM not processed |
| Welcome signs | Present in the original baseline | Geographic coordinates unresolved |

## Current branch work

- Startup diagnostics and fallback were added after the blue-screen failure.
- Two malformed Canvas `fillRect` calls in procedural texture generation were corrected to supply all four arguments.
- Regression coverage was added for those calls.
- The geographic preview now keeps the original baseline active by default after geographic data loads. The geographic world is an explicit switch, not an automatic replacement.
- The baseline's original vegetation count and hidden tuft state are restored outside geographic mode; the mobile vegetation budget applies only in geographic mode.
- A hold-to-run mobile control and Shift key use the confirmed movement speeds: walking 2.8 m/s, running 4.6 m/s, driving capped at 22 m/s.
- The original baseline and root index files remain untouched.
- Baseline-to-map player tracking uses a two-anchor approximate transform. It is not a survey-grade registration.
- GitHub CI passed for the current branch head on Node 20 and Node 22. Latest browser acceptance is still outstanding. Passing Node tests and CI does not prove correct Android rendering, movement, collision, or visual alignment.

## Development order and acceptance gates

### Gate 1 — baseline and startup
- Original baseline scene and all its controls render before, during and after geographic loading.
- No startup exception; geographic failure leaves baseline playable.
- Switch between baseline and geographic world without losing the map, camera controls or player state unexpectedly.
- Verify on Android browser, not only with source tests.

### Gate 2 — geographic world
- Compare roads, building placement, road widths, street names, landmarks and player location against the archived map and control points.
- Test building collisions, inner courtyards, road edges, and movement beyond the original baseline corridor.
- Keep source-backed geometry distinct from estimated dimensions and heights.

### Gate 3 — evidence assets
- Recover/register original photo sequence metadata before using photographs as textures.
- Download and process the identified LiDAR products before claiming terrain, building height or canopy accuracy.
- Build terrain from DEM; use DSM/CHM only for their supported purposes.
- Register mural and welcome-sign assets only after location/orientation evidence exists.

### Gate 4 — free-roam systems
- Preserve continuous movement and mobile controls.
- Implement enterable/stealable vehicles and clear on-foot/vehicle state transitions.
- Add interactions and sandbox systems only on top of the stable world and after gameplay acceptance tests.

### Gate 5 — performance and release
- Profile Android devices before deciding whether WebGPU, WebAssembly/C++, or a renderer migration is justified.
- Measure startup time, frame stability, memory and geometry load cost.
- No merge or deployment until the user approves the tested candidate.

## Evidence labels

- **Verified**: directly present in repository source, archived source data, or completed test output.
- **Estimate**: inferred dimensions, alignment, height, or placement; must remain labelled.
- **Unintegrated**: collected or indexed but not used in the rendered world.
- **Unknown**: evidence is missing or insufficient. Do not fill gaps with invented coordinates or geometry.
