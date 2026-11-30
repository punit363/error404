# Original basement surface assets

These two original images were generated with the built-in `image_gen` tool in generate mode. No input images, reference-image paths, or conversation-image attachments were passed to the generator. The user's supplied basement references were inspected only for material direction. These are surface albedo tiles for actual modeled 3D geometry, never room plates or object cutouts.

The generator returned 1,254 × 1,254 pixel PNG images despite the preferred 2,048 square size requested in the prompts. The production JPEGs preserve that native resolution; no upscaling or repainting was performed. JPEG encoding used native `sips` at quality 90. The original generated PNGs remain at their original tool paths.

- Timber production asset: `public/materials/timber-gnarled-albedo-v1.jpg`
- Timber original tool output: `/Users/punitpawar/.codex/generated_images/01a2298d-78a9-7541-8de7-3e441009c2c4/exec-4d00e4d7-80ce-4732-adff-9a68a5278d0b.png`
- Masonry production asset: `public/materials/masonry-eroded-albedo-v1.jpg`
- Masonry original tool output: `/Users/punitpawar/.codex/generated_images/01a2298d-78a9-7541-8de7-3e441009c2c4/exec-63df4130-1bd7-4e31-98c4-15165c59967e.png`

The timber grain runs horizontally in the texture's U direction. Geometry UVs should be oriented to match the length of each beam or plank. Both maps are albedo only. Existing procedural relief/roughness and real surface geometry supply depth; these images are not claimed as measured PBR scans or calibrated height maps. They were requested as repeatable tiles, but exact pixel-periodic seamlessness is not certified.

## Exact timber prompt

```text
Use case: photorealistic-natural
Asset type: physically based 3D material albedo texture, square seamless tile, ideally 2048 by 2048 pixels.
Primary request: A single continuous surface of century-old smoke-darkened hardwood timber, extremely convincing photographic material detail, not a scene or an object.
Composition/framing: Orthographic camera perpendicular to the flat surface, edge-to-edge material with absolutely no perspective, no board divisions or seams, grain runs horizontally across the square. Intended for mapping onto separately modeled beams and plank geometry.
Materials/textures: ancient gnarly dry black-brown walnut/oak timber, dense irregular elongated grain, split fibers, deep hairline checks, worn splinter lips, tiny worm holes, soot embedded in pores, old water-darkened patches, weathered end-grain curls and occasional small dead knot. Rich fine surface microstructure and larger organic variations; brittle dusty age, no clean planed timber.
Lighting: perfectly even neutral diffuse lighting; flat albedo capture with no baked directional shadows, no highlights, no vignette, no gloss.
Color palette: charcoal brown, desaturated dark umber and gray-brown weathering, readable surface detail rather than pitch-black fill; no orange honey color.
Constraints: a single original seamless tile, not an atlas or collage; no objects, no nails, no paper, no walls, no room, no border, no text, no watermark, no stylized illustration or game-like cartoon material.
```

## Exact masonry prompt

```text
Use case: photorealistic-natural
Asset type: physically based 3D material albedo texture, square seamless tile, ideally 2048 by 2048 pixels.
Primary request: An original photographic texture of eroded damp coarse limestone and old stone masonry face, a close material study with rich organic mineral detail, not a room or a wall arrangement.
Composition/framing: Orthographic view exactly perpendicular to a continuous rough mineral surface; edge-to-edge, seamless across every edge, no perspective. It will be mapped onto separately modeled irregular stones and masonry geometry.
Materials/textures: centuries of erosion on gray-brown limestone, rounded tiny chips, porous chalky mineral pits, weather-softened stone grain, coarse granular inclusions, irregular dark damp patches, subtle dusty salt deposits, hairline fissures, small darker mineral veins, subdued soil in recesses. Material variation at several scales, convincingly tactile.
Lighting: even neutral diffuse illumination, flat albedo capture without baked directional shadows or highlights, no vignette, no spotlight.
Color palette: neutral desaturated gray-brown, limestone taupe, smoky beige and cool dirty gray; dark moisture marks; no vivid orange or clean polished stone.
Constraints: a single original seamless material tile only. No visible regular bricks, no brick layout, no mortar grid, no large block outlines, no whole wall, no architecture, no objects, no floor or room scene, no atlas, no collage, no border, no text, no watermark, no stylized or cartoon rendering.
```

## Additional oxidized painted-steel tile

Generated with the built-in `image_gen` tool in generate mode, with no input images. The first attempt failed because application network permission was revoked; a single bounded retry succeeded. The result is a new surface albedo for modeled cabinets and utility boxes. It contains no room, wall, cabinet silhouette, or object cutout.

- Production asset: `public/materials/metal-oxidized-albedo-v1.jpg`
- Original tool output: `/Users/punitpawar/.codex/generated_images/01a2298d-78a9-7541-8de7-3e441009c2c4/exec-25b803cf-a003-4e2b-acf3-b7c8b94a5bb8.png`
- Native resolution: 1,254 × 1,254 pixels; production JPEG encoded with native `sips` quality 90. No upscaling or repainting.
- The loader exposes this independently nullable texture as `metal`, with the same sRGB/repeat/anisotropy settings as the other surface tiles. It is an albedo, not a measured roughness/height scan.

### Exact painted-steel prompt

```text
Use case: photorealistic-natural
Asset type: original physically based 3D material albedo texture, a square seamless tile, native 1024 to 1254 pixel detail is sufficient.
Primary request: A continuous close-up material surface of century-old dull olive-black painted sheet steel, convincingly photographic and heavily aged, intended for mapping onto independently modeled filing cabinets and utility boxes.
Composition/framing: Strict orthographic camera perpendicular to one continuous flat material surface, filling the entire square edge to edge. No perspective, no recognizable object, no object silhouette or physical sheet boundaries. Surface texture only.
Materials/textures: Almost black desaturated gray-olive enamel, many years of embedded dust and dirty matte oxidation. Subtle directional vertical water-run stains and dried grime trails; scattered fine scratches; irregular islands of microflaked paint with thin deep umber rust beneath, sparse tiny burnt-orange oxide edges within those damaged paint patches. Broad quiet dark painted areas remain between the detailed wear, with a few rubbed-through dull steel glints. Fine shallow pits, fragile paint crazing, believable layered old paint. Moisture streaks and mottling at multiple scales, fully opaque.
Color palette: Predominantly charcoal gray and very dark desaturated military olive, low restrained umber rust accents. Midtone surface detail should remain readable under a dim warm bulb. Rust covers less than fifteen percent, no bright orange fields.
Lighting: Perfectly even neutral diffuse flat albedo lighting, no directional baked shadow, no spotlight or vignette, no gloss reflections. Real material photography, never stylized.
Constraints: A single original tile requested repeatable in all directions, not an atlas. No flames, no lava, no red marbling, no all-over busy rust swirls. No rivets or bolts, no seams, no hinges, no handles, no text, no logos, no room, no wall or cabinet visible, no borders, no watermark.
```

## Additional black typewriter-enamel tile

Generated with the built-in `image_gen` tool in generate mode, with no input images. The image depicts only a continuous worn black enamel surface, with fine sparse oxidation and scratches; it is not a typewriter photograph, room background or object cutout. It supplies albedo on the independently modeled machine while the procedural bump and roughness maps remain in use.

- Production asset: `public/materials/typewriter-enamel-albedo-v1.jpg`
- Original tool output: `/Users/punitpawar/.codex/generated_images/01a2298d-78a9-7541-8de7-3e441009c2c4/exec-dabb3455-da54-49b9-a860-2dba1417fad6.png`
- Native resolution: 1,254 × 1,254 pixels; production JPEG encoded with native `sips` quality 90. No upscaling or repainting.
- The loader exposes this independently nullable texture as `enamel`, with the same sRGB/repeat/anisotropy settings as the other tiles. Exact pixel-periodic seamlessness is not certified.

### Exact typewriter-enamel prompt

```text
Use case: photorealistic-natural
Asset type: one original square seamless albedo material texture for an articulated 3D antique typewriter, native 1254 by 1254 detail preferred.
Primary request: A very convincing macro photographic material study of century-old BLACK typewriter enamel over cast iron. This image is only a continuous flat material surface, never an image of a typewriter or an object.
Composition/framing: Strict orthographic perpendicular surface view, fills the whole square from edge to edge, grain and wear evenly distributed at natural scale. No physical object boundaries or perspective, no panel framing, no large circular forms. Seamless repeating texture requested.
Materials/textures: Eighty-five to ninety percent of the surface is aged, near-black charcoal enamel, mostly intact yet minutely worn, subtly pitted and uneven. Delicate thin irregular flakes have chipped away in a few scattered small clusters, exposing dark umber oxide with restrained tiny orange-brown rust edges and a very few dull steel scratches. Some hairline surface crazing, decades of handling abrasion, accumulated soot in microscopic recesses, dry powdery oxidation grains, fine pinholes, short fine rubbed marks. Rich believable fine photographic microstructure and gentle broad variations in blackness. Natural irregular wear, never a painted pattern. Make chips and fine scratches legible without brightening the dark background.
Color palette: Dominant black and neutral dark charcoal. Fine sparse oxide accents in subdued umber and warm rusty orange. Tiny worn metallic gray highlights. No olive green, no beige or bronze all-over surface.
Lighting: Diffuse low-contrast neutral flat material capture, no baked spotlight, no hard shadows, no directional highlights, no vignette. The image will receive its warm filament lighting from a real-time 3D scene; do not simulate that scene's illumination here.
Constraints: Generate exactly one material tile, not an atlas or collage. No typewriter, keyboard, keys, ribbon spool, machine parts, room, furniture, masonry, paper, object outline, physical edge or 3D perspective. No wide rust islands, camouflage blotches, circles, coin shapes, lava, flaming red swirls, checkerboard texture, green filing-cabinet paint, glossy plastic, stylized illustration. No lettering, no words, no watermark, no border.
```
