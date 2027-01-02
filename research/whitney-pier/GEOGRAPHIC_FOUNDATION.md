# Whitney Pier geographic foundation — evidence and acceptance status

## Objective

Build the geographic substrate first. The improved standalone driving baseline is protected. Geographic work is developed in the separate browser digital-twin/gameplay path and must not replace or redesign the baseline experience.

## Geographic origin and coverage

- Target corridor: Victoria Road / NS-28, Whitney Pier, Sydney, Nova Scotia.
- Victoria Road OSM way 162492933 has representative point 46.1551961, -60.1827915 and mapped bounds south 46.1520721, north 46.1578355, west -60.1850739, east -60.1814947.
- The recommended spawn is snapped to the nearest point on Victoria Road way 162492933, only 0.004 m from its mapped centreline. The corresponding road heading is 29.738 degrees clockwise from north.
- The game now requests a 0.009-degree radius around the spawn (approximately 1 km north/south and 0.69 km east/west at this latitude), rather than the former 0.0045-degree radius.
- Ground plane extent increased to 2,400 m to avoid clipping the wider data envelope.
- Full connected OSM way geometries are retained by Overpass even where a way extends beyond the query bbox.

## Archived OSM extract — 2027-01-02 00:55:01 UTC

Query bounds: 46.1475 to 46.1630 N, -60.1930 to -60.1760 W.

| Feature | Retrieved |
|---|---:|
| Total OSM elements | 1,220 |
| Road ways | 262 |
| Unique named roads | 60 |
| Building way footprints | 939 |
| Closed building rings | 939 |
| Building multipolygon relations | 0 |
| Railway ways | 12 |
| Power ways | 2 |
| Mapped power poles | 3 |
| Mapped tree nodes | 0 |

The OSM extract is archived in research/whitney-pier/osm-base.geojson with its counts and provenance in osm-base-manifest.json. The browser API serves this deterministic snapshot while the player remains inside its bounds; outside that area it falls back to live Overpass. Road tags include source references such as NRCan CanVec. The 939 building rings pass closure checks, but closure alone does not establish parcel alignment, facade accuracy, roof form or measured height.

## Additive driving preview

An additive preview is available at /whitney-pier-digital-twin.html. It retains the improved baseline's one-thumb driving/walking controls, time/weather controls and camera experience, but loads the archived OSM road network and building footprints at their mapped WGS84 positions. The original public/index.html and canonical Victoria Road, Whitney Pier.html remain unchanged.

The preview currently:
- Renders the 262 OSM road ways and 939 closed building footprints from the archived snapshot.
- Uses OSM lane counts/surface tags where present; road widths fall back to estimates where absent.
- Uses mapped building footprints and multipolygon holes; because height tags are absent, it uses a clearly recorded 6.2 m default estimate for unmeasured buildings.
- Labels the mapped GAS+ site, Henry St Pub building, mural building location and NS-28 bridge crossing.
- Adds the three mapped utility pole locations and mapped power-line geometry; pole and wire heights are estimates.
- Adds generic moving vehicles along the mapped Victoria Road segment.
- Prevents movement through building footprints and confines movement to the snapshot bounds.

It does not yet depict the actual mural artwork, welcome signs, a complete tree inventory, accurate façade/roof materials, measured building heights, or the elevated overpass deck. The overpass is horizontally georeferenced but remains vertically unverified. This is a geographic validation preview, not the finished photorealistic digital twin.

## Road topology and footprint validation

A node-reference graph was built from the archived OSM road ways:
- 262 road ways, 1,418 unique referenced nodes.
- 261 ways / 1,365 nodes form the main connected road network.
- The only separate component is way 162493385, an unnamed `highway=track` with 53 nodes extending south beyond the project bounds. It is not a named street.
- All 939 building footprints are closed Polygon rings. The extract contains no building multipolygon relations.

This verifies connectivity of the main mapped street network and ring closure, not survey accuracy or completeness against every municipal street. Francis Street remains unresolved; the CBRM map and OSM spelling discrepancies are tracked separately.

## Street-name reconciliation against the CBRM map

The 1:3,000 CBRM map and local parish records expose two OSM naming discrepancies:
- OSM way 162492228 is tagged Middle Street, but the 2017 Galicia Street naming bulletin documents the change from Middle Street to Galicia Street at Wesley Street. The renderer now displays Galicia Street while retaining the original OSM source tag.
- OSM ways 162492705, 162492706, 162492707 and 162492708 are tagged Summitt Street. The CBRM map spells this Summit Street. The renderer displays Summit Street and retains the OSM spelling in source metadata.
- Francis Street appears on the CBRM map but no named OSM way for it was found in the archived extract. Its exact geometry remains unresolved and is an acceptance blocker.

## Named landmarks now tied to mapped geometry

- **Canadian Tire Gas+ — 610 Victoria Road.** Fuel-area way 1582520846 and associated building way 1582520844. The site footprint is georeferenced. Exact pump/island arrangement, signage and facade details remain unverified.
- **Henry St Pub — 722 Victoria Road.** POI node 3499738426 and building footprint way 585144720. The building is now distinguishable from the POI anchor.
- **Victoria Road mural — 890 Victoria Road.** Discount Dollar Store footprint way 585144752. A 2024 conference paper documents Keith Baldwin completing the black-and-orange steelworks mural on the Discount Dollar Store exterior in October 2015. The exact wall orientation and whether the mural remains today are unknown.
- **Victoria Road / NS-28 bridge.** Way 162492894 is tagged bridge=yes, layer=1, maxheight=4.1. This is a mapped bridge segment; its vertical profile and exact relationship to the railway must be independently checked before assigning a deck elevation.
- **Welcome signs.** No verified current coordinates. A 2013 tourism assessment reported no gateway sign observed at that time; that does not prove no sign exists today.

## Critical building-data limitation

In this extract, **zero of 939 buildings** have OSM height, floor-count, building-material, colour or roof-shape tags. Current generated heights and generic wall materials therefore remain estimates. Do not label them accurate or use them as acceptance evidence.

No building multipolygon relations were returned. The server now requests and preserves relation outer/inner rings if present, and the renderer supports inner rings, but this extract has not demonstrated a multipolygon case.

## Physical infrastructure evidence

- 12 railway ways are present.
- Two power-related ways and three mapped power-pole nodes are present.
- No natural=tree nodes were returned.
- These are OSM coverage counts, not a complete inventory. Utility poles, overhead wires, trees and street furniture must be cross-checked against current imagery.

## Provincial LiDAR coverage confirmed

The Nova Scotia DataLocator Elevation Explorer index confirms complete 2018 LiDAR coverage across **nine 1 km tiles** intersecting the project bounds. The 2018 project is project number 201801, acquired in 2018, using RIEGL VQ1560i/Q780 sensors and LAS 1.4.

- Actual point density: 9.40–12.91 points/m² across the nine tiles.
- Total indexed point count: 177,027,320.
- Combined compressed LAZ size: approximately 0.543 GB.
- Acquisition dates in these tiles: 24 July to 26 August 2018.
- Horizontal reference: NAD83(CSRS) 2010 / UTM Zone 20N (EPSG:2961).
- Vertical datum: CGVD2013.
- Project-reported vertical accuracy: NVA RMSEz 8.0 cm (15.6 cm at 95% C.I.); VVA RMSEz 14.7 cm (28.8 cm at 95% C.I.).

The provincial 10K derived-product index also lists complete 1 m resolution 2018 DEM, DSM, CHM, HILL, INT and RAW_DEM products for sheets 1046150060100 and 1046100060100. This is the missing route to real terrain and height information:
- DEM: bare-earth terrain and approach profiles.
- DSM: roofs, structures and other surface elevations.
- DSM minus DEM / CHM: building and vegetation height candidates.
- LAZ: point-level classification and more precise structure extraction.

**Important:** coverage and metadata are verified, but the LAZ/GeoTIFF files have not yet been downloaded or processed. The current preview still uses a 6.2 m estimated building-height fallback. Do not claim LiDAR-derived building heights until the raster/point-cloud products have been acquired, inspected and sampled against known controls.

Tile names, point counts, densities, dates, product names and coordinate metadata are recorded in research/whitney-pier/lidar-coverage.json. Download through the provincial Elevation Explorer, one tile at a time: https://nsgi.novascotia.ca/datalocator/elevation/

## Official geographic cross-checks still required

1. CBRM Downtown Whitney Pier property-boundary aerial map, scale 1:3,000: https://cbrm.ns.ca/wp-content/uploads/2025/10/CBRM-Development-Support-Program-Downtown-Whitney-Pier.pdf
2. GeoNOVA Base Mapping describes provincial topographic mapping and 20 cm orthophoto imagery: https://geonova.novascotia.ca/base-mapping
3. The provincial NSODB 10K Orthophotos ArcGIS service describes its imagery as the most current provincial 1:10,000 colour aerial photography resource series and exposes a cached map service: https://nsgiwa.novascotia.ca/arcgis/rest/services/BASE/BASE_NSODB_10k_UT83/MapServer. A direct export attempt for this area returned HTTP 500, so no orthophoto raster has been acquired or overlaid yet.
4. GeoNOVA DataLocator states that orthophoto GeoTIFF/mrSID products may require ordering and a restricted data-use licence: https://nsgi.novascotia.ca/datalocator/indexing/
5. CBRM mapping requests/contact: https://www.cbrm.mwvdev.info/mapping.html

The CBRM PDF is useful for visual cross-checking but is not a georeferenced orthophoto source file. Do not stretch it over the world and call the result surveyed.

## Acceptance status

**BLOCKED — geographic foundation is improved but not yet accurate enough for photorealistic asset placement.**

Completed in this branch:
- Expanded OSM query envelope and archived 1,220 OSM elements (262 roads, 939 building footprints, rail and power features).
- Default Whitney Pier world load now uses the committed OSM snapshot within its mapped bounds, rather than depending on Overpass availability for the core area.
- Preserve roads, buildings, railway, power and landmark feature classes.
- Request building multipolygon relations and preserve outer/inner rings.
- Added named landmark IDs and footprint anchors.
- Increased world ground extent.
- Kept building heights explicitly estimated when source tags are absent.

Still required:
- Run the live npm run audit:geo against the updated endpoint.
- Verify road graph connectivity and junctions; the bridge/rail intersection is now confirmed from intersecting OSM way geometries. Identify the exact Francis Street geometry shown on the CBRM map.
- Compare all footprints and road edges against licensed provincial orthophoto/NS Topographic Database data.
- Acquire and process the verified 2018 LiDAR LAZ/DEM/DSM/CHM products to derive building heights, roof forms, terrain and canopy heights; compare against current orthophoto for changes.
- Establish mural facade, welcome signs, tree positions and complete utility infrastructure from current street-level evidence.
- Verify in-browser north-up overlay against the same geographic controls.

## Local verification

With the server running on port 3002:

~~~sh
npm run audit:geo
npm test
npm run smoke
~~~

Do not proceed to additional rendering effects until the geographic audit and imagery cross-checks close the remaining blockers.

## Provenance

- OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/
- Nominatim: https://nominatim.openstreetmap.org/
- CBRM Downtown Whitney Pier map: https://cbrm.ns.ca/wp-content/uploads/2025/10/CBRM-Development-Support-Program-Downtown-Whitney-Pier.pdf
- GeoNOVA Base Mapping: https://geonova.novascotia.ca/base-mapping
- GeoNOVA DataLocator: https://nsgi.novascotia.ca/datalocator/indexing/
- Historical mural report: https://nova0000scotia.blogspot.com/2015/11/springhill-mining-disaster-big-one.html
