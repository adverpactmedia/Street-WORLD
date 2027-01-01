# Streetworld asset acquisition and production pipeline

## Status

This is an acquisition/production register, not a claim that the listed binaries have already been downloaded or integrated. Every asset must be downloaded from its original source, checked against its individual licence, optimized, and tested in the browser before it is treated as integrated.

## Approved source shortlist

| Source | Intended use | Licence / constraints |
|---|---|---|
| [Poly Haven](https://polyhaven.com/) | Photoreal props, scanned nature assets, PBR textures, HDRIs | Site states all assets are CC0. Retain source URL and asset identifier in the manifest anyway. |
| [ambientCG](https://ambientcg.com/) | Seamless PBR materials: concrete, asphalt, brick, wood, soil, metal, glass-adjacent surfaces | CC0 catalogue; verify the individual asset page and package contents. |
| [Mixamo](https://www.mixamo.com/) | Humanoid auto-rigging and animation clips | Adobe account/service terms apply. Validate redistribution and runtime use for the selected workflow. |
| [Blendkit](https://www.blendkit.com/docs/licenses/) | Additional production models and materials | Each item is either Royalty Free or CC0. Record the exact licence shown on each asset page; Royalty Free assets cannot be redistributed as standalone models. |
| [Sketchfab](https://sketchfab.com/) | Specific specialist models where no suitable CC0 alternative exists | Per-model licensing varies. Only download when the model page explicitly grants a compatible licence; preserve attribution for CC-BY. |

## Specific Poly Haven candidates identified

- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) — CC0, photoreal conifer source asset. The published source is extremely dense (reported 8 million triangles), so it must be retopologized/decimated and supplied with multiple LODs before browser use.
- [Island Tree 01](https://polyhaven.com/a/island_tree_01) — CC0 coastal tree source asset; also requires runtime LOD generation.
- [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) — CC0 scanned stump/ground-detail asset; create lower LODs and compressed textures.
- [Island Tree 02](https://polyhaven.com/a/island_tree_02) — CC0 coastal tree candidate.

## Asset classes to source or create

1. Environment: tree species, shrubs, grass clumps, rocks, cliffs, soil, gravel, road debris, curbs, street furniture.
2. Architecture: modular wall/facade systems, doors, windows, roofs, gutters, chimneys, porches and foundations. Real-world footprints/heights remain sourced from geospatial data; visual detail must not falsify measured geometry.
3. Vehicles: original generic contemporary vehicle designs with distinct sedan, SUV, pickup, van, emergency and commercial classes. Avoid manufacturer badges and exact protected trade dress unless licensed. Require separated wheels, steer pivots, suspension anchors, glass, lights, interior, collision proxy and LODs.
4. Characters: original base meshes, UVs, PBR clothing, skeletons, facial/hand rigs, walk/run/idle/interact clips and mobile-friendly hair cards or groom LODs.
5. Materials: albedo/base colour, normal, roughness, metalness and optional AO/height maps. Use texture atlases and KTX2/Basis compression for delivery.
6. Lighting: HDRI source for environment lighting, plus authored dynamic sun/sky/fog shaders. HDRI does not replace time-of-day lighting.
7. Effects: authored shader/particle systems for dust, rain, snow, smoke, sparks, foliage motion and cloud layers.

## Reference-to-model reconstruction rules

Video and images can guide reconstruction, but a single screenshot cannot establish hidden geometry, dimensions, topology or accurate material response. For a model to be reconstructed from footage, collect:
- original high-resolution video or a set of overlapping stills;
- multiple viewpoints around the subject, ideally a full orbit;
- stable focus/exposure and minimal motion blur;
- known scale reference or surveyed dimensions;
- permission to use the footage and any identifiable subject/property.

Use photogrammetry/NeRF/3D Gaussian splatting only as source reconstruction aids. For a real-time game asset, convert the result into clean topology, UVs, baked PBR maps, collision geometry and LODs. Do not ship a raw high-density scan as the interactive mesh.

## Runtime delivery requirements

- Canonical runtime format: glTF 2.0 / GLB.
- Validate coordinate orientation, scale in metres, normals, tangents, UVs, material slots and texture references.
- Generate at least three LODs for large/complex assets; use impostors or billboards for distant vegetation where acceptable.
- Keep collision meshes separate from render meshes.
- Instance repeated foliage/props; do not create one draw call per blade or pebble.
- Use KTX2/Basis textures, mipmaps and bounded texture budgets.
- Record triangle count, texture dimensions, download size, memory estimate, source URL, creator, licence identifier, attribution text and modification history.
- Never load production assets from an unpinned third-party hotlink. Vendor approved files into the repository or a controlled asset store and pin versions/hashes.

## Existing implementation gap

The current `public/js/world3d.js` builds roads as simple strips and buildings as axis-aligned `BoxGeometry` volumes with flat roof boxes. It has no asset catalogue, glTF loader, facade/roof reconstruction, vegetation instancing, LOD manager, PBR texture pipeline or asset provenance checks. The existing scene materials are basic `MeshStandardMaterial` instances.

The first implementation should replace the primitive building massing with footprint-aware geometry and add a tested GLB asset pipeline, without removing the existing fallback world or changing gameplay systems. Asset ingestion and renderer integration must be measured on Android before increasing asset density.

## Evidence and licence discipline

A source being free to view or download does not mean its assets are free to redistribute. The per-asset licence is authoritative. Keep a copy of the licence/attribution record with each imported asset. No asset should be committed until its licence, origin, size, technical compatibility and optimization status are recorded.
