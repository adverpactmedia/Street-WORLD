# Whitney Pier geographic foundation — acceptance baseline

## Current diagnosis

The previous default spawn (`46.15985, -60.18466`) is the mapped Whitney Pier suburb representative point, not a verified point on Victoria Road. The playable world therefore requested OSM data around a neighbourhood centroid rather than a road-specific control point. This is a material source of misalignment.

## Geographic control

- Target road: Victoria Road / NS-28.
- OSM way: [162492933](https://www.openstreetmap.org/way/162492933).
- Nominatim representative point: 46.1551961, -60.1827915.
- Mapped way bounding box: south 46.1520721, north 46.1578355, west -60.1850739, east -60.1814947.
- Henry St. Pub: OSM node 3499738426 at 46.1554270, -60.1827745; address 722 Victoria Road.
- Additional address reference: 836 Victoria Road, OSM way 162494317 at 46.1573374, -60.1845356.

These are OSM/Nominatim references, not ground-survey control. Do not treat the geocoder representative point as a surveyed road-centreline vertex.

## What is changed

1. Default spawn is moved from the suburb centroid to the representative point of the actual Victoria Road way.
2. Initial OSM query radius is widened to 0.0045 degrees, the API's existing maximum, so the first loaded tile includes more of the named cross-street network.
3. A control-point registry records source IDs, coordinates, confidence, and unresolved landmarks.

## What is not yet verified

- Complete Victoria Road centreline and all connected street segments.
- Road-edge widths, curbs, sidewalk extents, elevation and junction topology.
- Building multipolygon relations, inner rings, parcel-to-building correspondence, and building heights.
- GAS+ exact building footprint and entrance.
- Henry St. Pub building footprint and façade.
- Mural facade, overpass deck/clearance, welcome signs, trees and utility infrastructure.

## Local data audit\n\nWith the server running on port 3002, run:\n\n\`\`\`sh\nnpm run audit:geo\n\`\`\`\n\nThe audit queries the same local OSM endpoint used by the game, checks that Victoria Road and Henry Street are present, measures the Henry St. Pub reference point against the Victoria Road centreline, and reports road/building coverage. It is a data-presence and alignment check, not proof of surveyed accuracy.\n\n## Acceptance gates (must pass before graphics work)

1. OSM query returns the Victoria Road way and named street segments around the spawn.
2. The road network contains no disconnected gaps at way joins and no duplicate overlapping road strips.
3. Control anchors resolve within 8 m of their corresponding mapped road/feature geometry (address geocoder points are checked against their own feature, not assumed road centreline).
4. All buildings are valid closed rings or correctly assembled multipolygon relations; holes remain holes.
5. Every displayed building carries OSM ID, source, height source, and confidence; estimated heights remain explicitly estimated.
6. Named landmarks are not spawned until their own coordinate and footprint evidence are registered.
7. A browser map overlay and in-game minimap show the same north-up geometry and control points.
8. The exact Victoria Road baseline HTML remains unchanged.

## Data provenance

- OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/
- Nominatim search API: https://nominatim.openstreetmap.org/
- CBRM Downtown Whitney Pier property-boundary map (1:3,000): https://cbrm.ns.ca/wp-content/uploads/2025/10/CBRM-Development-Support-Program-Downtown-Whitney-Pier.pdf
- Nova Scotia GeoNOVA data locator: https://nsgi.novascotia.ca/datalocator/indexing/

The CBRM map is a useful visual/property-boundary cross-check. It is not a substitute for a licensed, georeferenced parcel or orthophoto dataset.
