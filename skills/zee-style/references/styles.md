# Style fit reference

Generated from the style catalog and the style fit data by `pnpm docs:schema`. Do not edit by hand.

Numbers are relative to the object height unless stated. `bevelRadius` 0.02 means a bevel of 2% of the height.
The recipes in `../SKILL.md` say how to use them; `zee-tool style <target> --style <id> [--adapt]` applies the look, the scene camera and the adapt ops.

| Style | Segments | Normals | Roundness | Bevel | Min feature | Colours | Projection | Elevation | Margin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `source` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `illustration` | smooth | smooth | 0.4 | 0.012 | 0.02 | 10 | orthographic | 35.264 | 0.1 |
| `lineart` | medium | smooth | 0.25 | 0.01 | 0.03 | 8 | orthographic | 35.264 | 0.08 |
| `sketch` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `grain` | medium | smooth | 0.5 | 0.02 | 0.03 | 6 | perspective | 12 | 0.1 |
| `toon` | medium | smooth | 0.35 | 0.015 | 0.025 | 6 | perspective | 10 | 0.12 |
| `paint` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `drybrush` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `screentone` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `pixel` | lowpoly | facet | 0.15 | 0.01 | 0.04 | 16 | orthographic | 30 | 0.2 |
| `sprite` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `retro` | lowpoly | facet | 0.1 | 0 | 0.04 | 16 | perspective | 10 | 0.25 |
| `dither` | medium | smooth | 0.3 | 0.01 | 0.05 | 16 | orthographic | 10 | 0.12 |
| `subsurface` | smooth | smooth | 0.7 | 0.04 | 0.05 | 5 | perspective | 15 | 0.15 |
| `vinyl` | smooth | smooth | 0.8 | 0.05 | 0.03 | 4 | perspective | 5 | 0.12 |
| `clay` | smooth | smooth | 0.9 | 0.045 | 0.02 | 7 | perspective | 15 | 0.15 |
| `felt` | smooth | smooth | 0.85 | 0.04 | 0.03 | 6 | perspective | 5 | 0.1 |
| `lowpoly` | lowpoly | facet | 0.05 | 0 | 0.04 | 12 | perspective | 20 | 0.2 |
| `gradient` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `poster` | lowpoly | facet | 0.1 | 0.008 | 0.02 | 17 | perspective | 30 | 0.04 |
| `riso` | medium | smooth | 0.5 | 0.02 | 0.04 | 4 | orthographic | 25 | 0.12 |
| `ink` | medium | smooth | 0.2 | 0.01 | 0.015 | 2 | orthographic | 35.264 | 0.1 |
| `duotone` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `hatch` | medium | smooth | 0.35 | 0.015 | 0.025 | 6 | perspective | 10 | 0.1 |
| `wire` | medium | smooth | 0.2 | 0.01 | 0.03 | 2 | orthographic | 30 | 0.2 |
| `hologram` | smooth | smooth | 0.4 | 0.01 | 0.02 | 4 | perspective | -5 | 0.15 |
| `nocturne` | medium | smooth | 0.3 | 0.01 | 0.01 | 16 | perspective | 25 | 0.12 |
| `ocean` | medium | smooth | 0.5 | 0.02 | 0.03 | 6 | perspective | 10 | 0.1 |

## source: Source

The mesh keeps its own materials, the scene its lights and post.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## illustration: Illustration

Two tones, ink outlines and a flat cast shadow that take their colour from the background.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.4, bevel radius 0.012, smallest feature 0.02.
- Separate parts: yes.
- Chunky bevelled solids with 48-64 radial segments so silhouettes stay smooth at 4x zoom.
- Give every sub-object its own part name (kit option `part`): the outline pass draws no line where meshes of one part meet.
- Bevel 1-1.5% of the height on hard-surface props; thin parts at least 2 px at output scale.

### Palette

- At most 10 colours. Built-in palettes: `illustration`.
- Use the Snuffle ramps (indigo, peach, pistachio, butter, lavender) at steps 300-600; one colour per part.

### Scene

- Orthographic, elevation 35.264 deg, azimuth 45 deg, margin 0.1.
- Ground: flat cast shadow on the background (look.shadow flat). Background: one of the illustration backgrounds (Indigo 400 default).
- True isometric: elevation 35.264, azimuth 45; render at 2x for crisp 1 px lines.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":35},{"op":"snapColors","palette":"illustration"}]
```

### Avoid

- Perspective cameras (the style expects isometric).
- Details under 3 px at output size (they turn into line clutter).
- Ambient occlusion and gradients.

## lineart: Line art

Flat white fills with a single-colour ink outline, a heavier silhouette and a pale flat shadow.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.25, bevel radius 0.01, smallest feature 0.03.
- Separate parts: yes.
- CAD-like bevelled solids with a chamfer of 1-2% of the height (1-2 segments) on every edge, so a thin highlight remains.
- Every sub-object separate (ids drive the edges); cylinders 32 segments.
- Planar faces flat, rounded faces smooth (weighted normals) so only real creases draw lines.

### Palette

- At most 8 colours. Built-in palettes: `lineart-blue`.
- White main body plus 6-8 saturated spot colours for props.

### Scene

- Orthographic, elevation 35.264 deg, azimuth 45 deg, margin 0.08.
- Ground: none; a flat cast shadow tinted by the ink. Background: background colour only.
- Render at 2x and downsample for 1 px lines; subject centred with 8% margins.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":30}]
```

### Avoid

- Perspective.
- Ambient occlusion and gradients.
- Details smaller than 3 px.
- Coplanar surfaces without separate parts.

## sketch: Sketch

One-ink construction sketch: tinted tone fills under thick-thin lines that overshoot.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## grain: Grain

Saturated poster gradients broken up by film grain in the shade, with a long hard shadow.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.5, bevel radius 0.02, smallest feature 0.03.
- Separate parts: no.
- Long simplified volumes: limbs as tubes of about 16 radial segments, blocks for garments, caps for heads; 3-10k triangles.
- Smooth normals so the gradient shading flows.
- Big readable shapes (minimum feature 3% of the height): grain eats detail.
- Exaggerate near-camera hands and feet.

### Palette

- At most 6 colours. Built-in palettes: `grain-poster`.
- 5-6 colours, 2-3 of them neutral (white, black, skin); a dominant background colour; shadow colours hue-shifted.

### Scene

- Perspective 35 mm, elevation 12 deg, azimuth 20 deg, margin 0.1.
- Ground: a plane at the bottom edge catching a long hard shadow. Background: gradient with a large back shape.
- Low camera angle with strong foreshortening, subject offset against a large flat circle.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180}]
```

### Avoid

- Realistic ambient occlusion or specular.
- Soft shadows (the shadow is long and hard).
- Balanced symmetric centred composition.

## toon: Toon

Banded cel shading with a tinted shade, a hard highlight, a rim light and an ink outline.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.35, bevel radius 0.015, smallest feature 0.025.
- Separate parts: yes.
- Simple convex volumes with a clean silhouette and no interior noise; 2-5k triangles; sharp bevels only where wanted.
- Smooth, consistent normals so the outline hull stays closed at hard edges.
- Separate parts (face, hair, clothes) so the outline segments them.

### Palette

- At most 6 colours. Built-in palettes: `toon-6`.
- 3-6 base colours, each with a matching shade tone.

### Scene

- Perspective 60 mm, elevation 10 deg, azimuth 30 deg, margin 0.12.
- Ground: soft contact shadow. Background: solid or plain gradient.
- Slightly low angle, centred subject with margin (fov 35-50).

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":45}]
```

### Avoid

- Thin geometry (the outline swallows it).
- Open meshes with an outline hull.
- Heavy textures.

## paint: Paint

Gouache planes with warm light, violet shade and brush-broken edges.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## drybrush: Dry brush

Flat gouache with dry-brush shadow edges and a coloured hand-drawn line.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## screentone: Screentone

Vector realism: smooth gradients, hard shadow shapes, halftone highlights and grain.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## pixel: Pixel

Chunky pixels with normal and depth edge highlights.

### Geometry

- Segments `lowpoly`, normals `facet`, roundness 0.15, bevel radius 0.01, smallest feature 0.04.
- Separate parts: yes.
- Chunky simple primitives, lightly bevelled (1-2 segments).
- Minimum feature = 1.5x the pixel size in world units (features smaller than 1-2 low-res pixels vanish).
- Faceted normals on crystals, smooth on soft shapes: the normal-edge pass lights every crease.
- Separate parts into distinct meshes so depth and normal edges delineate them.

### Palette

- At most 16 colours. Built-in palettes: `pixel-16`.
- 8-16 colours; textures 16-64 px with nearest filtering.

### Scene

- Orthographic, elevation 30 deg, azimuth 45 deg, margin 0.2.
- Ground: checker or flat tile; soft shadow. Background: flat colour.
- Pixel-aligned orthographic isometric; the subject fills about 60% of the frame.

### Adapt ops (`--adapt`)

```json
[{"op":"simplify","ratio":0.5},{"op":"snapColors","palette":"pixel-16"}]
```

### Avoid

- Perspective cameras.
- Mipmaps and linear filtering.
- Subpixel camera motion.
- Tiny geometry and high-frequency textures (shimmer).

## sprite: Sprite

Isometric pixel-art sprite: three flat tones per hue and a dark one-pixel outline.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## retro: Retro

Low-res faceted shading with posterized colour and vertex jitter.

### Geometry

- Segments `lowpoly`, normals `facet`, roundness 0.1, bevel radius 0, smallest feature 0.04.
- Separate parts: yes.
- 300-1500 triangles for a human, quads and triangles visible, no subdivision.
- Limbs 6-8 sides, heads 12-16 sided spheres.
- Split long polygons (1-2 cuts on anything wider than 25% of the screen): affine warp and vertex snapping tear large triangles.
- Vertex colours instead of fancy materials; separate head, torso and limbs so a 12 fps vertex animation can step.

### Palette

- At most 16 colours. Built-in palettes: `retro-16`.
- 16-32 colours, textures 64-128 px with nearest filtering and baked shading.

### Scene

- Perspective 24 mm, elevation 10 deg, azimuth 25 deg, margin 0.25.
- Ground: flat tile with a low-res texture, or none. Background: solid mid-grey.
- Wide field of view (60-75 degrees), eye-level or slightly high; character at 40-60% of the frame.

### Adapt ops (`--adapt`)

```json
[{"op":"simplify","triangles":1200},{"op":"facet"},{"op":"snapColors","palette":"retro-16"}]
```

### Avoid

- Smooth high-poly normals.
- Normal maps and specular.
- Anti-aliasing and mipmaps.
- Strong saturation.

## dither: Dither

Cel bands in a small fixed palette with ordered dithering.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.05.
- Separate parts: yes.
- Anime-proportioned low/mid-poly heads (3-6k triangles) with clean stylised planes.
- Hair as 6-10 chunky separate clumps; faces nearly flat with eyes as separate flat-colour meshes.
- Smooth normals on skin and cloth so band thresholds fall in clean arcs, faceted on hair clump tips.
- Design shapes to read at 320 px wide; features under 2 low-res pixels vanish.

### Palette

- At most 16 colours. Built-in palettes: `pc98-16`.
- 16 colours shared by the whole scene (skin 3 tones, hair 3, cloth 3, outline, white, 2 background); assign materials to palette indices.

### Scene

- Orthographic, elevation 10 deg, azimuth 25 deg, margin 0.12.
- Ground: minimal. Background: flat-painted plane with a dithered gradient.
- Frontal three-quarter bust or full figure; snap the camera to the pixel grid.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":50},{"op":"snapColors","palette":"pc98-16"}]
```

### Avoid

- PBR and full-resolution gradients.
- More than 16 colours.
- Outlines thicker than one low-res pixel.
- Sub-pixel camera motion.

## subsurface: Subsurface

Light glowing through the surface, lit from behind.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.7, bevel radius 0.04, smallest feature 0.05.
- Separate parts: no.
- Translucency needs volume: closed, rounded, fairly thick forms; minimum thickness about 5% of the size (thin tips glow most).
- 5-20k triangles, smooth normals, consistent winding, clean topology.
- No coplanar interior faces (they corrupt back-face depth).

### Palette

- At most 5 colours. Built-in palettes: `subsurface-warm`.
- One warm hue family plus a dark neutral.

### Scene

- Perspective 60 mm, elevation 15 deg, azimuth 30 deg, margin 0.15.
- Ground: soft shadow. Background: dark neutral gradient.
- Subject at two-thirds view, strong light behind and slightly above.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180},{"op":"round","amount":0.3}]
```

### Avoid

- Open meshes.
- Intersecting parts.
- Uniform-thickness slabs (no glow variation).
- Many overlapping translucent objects.

## vinyl: Vinyl

Smooth toy plastic with a soft glow and a saturated gradient.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.8, bevel radius 0.05, smallest feature 0.03.
- Separate parts: yes.
- Oversized head (head to body 1:2.5-3), simplified features (dot eyes as separate smooth meshes), bevelled ears and hands; 20-50k triangles.
- Keep real thickness on ears and nose (3-5% of the head) for the glow.
- Clothes with thickness (a shell offset of 1-2% from the body), seams, buttons and pockets sculpted, not textured.

### Palette

- At most 4 colours. Built-in palettes: `vinyl-coral`.
- 3-4 colours per image (skin, hair, red, white) on a saturated coral background.

### Scene

- Perspective 85 mm, elevation 5 deg, azimuth 15 deg, margin 0.12.
- Ground: soft contact shadow. Background: saturated vertical gradient.
- Portrait framing at chest level, slightly off-axis, subject about 65% of the height.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180},{"op":"inflate","amount":0.01},{"op":"round","amount":0.4}]
```

### Avoid

- Sharp specular hotspots on skin.
- Subsurface on every material (only skin, ears, bubble).
- Flat lighting with no rim.

## clay: Clay

Matte pastel clay under a large soft light.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.9, bevel radius 0.045, smallest feature 0.02.
- Separate parts: yes.
- Everything chunky and bevelled: bevel radius 3-6% of the part size, 3-4 segments, smooth normals.
- Minimum feature about 2% of the composition height.
- Tubes with 24-48 radial segments; consistent thickness across parts.
- Leave 1-2% gaps between parts so AO draws contact lines.

### Palette

- At most 7 colours. Built-in palettes: `pastel-clay`.
- 4-6 pastel hues plus one near-neutral; one colour per part with value variation of 5%.

### Scene

- Perspective 45 mm, elevation 15 deg, azimuth 0 deg, margin 0.15.
- Ground: none visible; a soft contact shadow catcher. Background: flat grey-lilac.
- Front or slightly top-down (10-20 degrees), centred poster composition.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180},{"op":"round","amount":0.6},{"op":"inflate","amount":0.008}]
```

### Avoid

- Sharp 90 degree edges (dark or glinting lines).
- High-frequency textures and glossy highlights.
- Intersections without AO.

## felt: Felt

Needle-felted wool: fibre shells with flyaways, a fuzzy rim, warm soft light on a red gradient.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.85, bevel radius 0.04, smallest feature 0.03.
- Separate parts: yes.
- Soft, slightly lumpy forms: noise displacement of 2-5% of the head size; head 15-30k triangles with smooth normals.
- Hair as separate thick rope or clump meshes (twisted tubes, 8-12 radial segments) so shells grow along them.
- UVs without stretching and uniform texel density: fibre density depends on UV.
- Ears, nose and tongue as separate parts with a thin crease (1-2% of the size) where felt pieces join.
- Eyes smooth and glossy, teeth smooth matte.

### Palette

- At most 6 colours. Built-in palettes: `felt-warm`.
- Muted but saturated local colours: a warm skin family, brown hair, one garment colour.

### Scene

- Perspective 70 mm, elevation 5 deg, azimuth 20 deg, margin 0.1.
- Ground: none; soft shadow. Background: smooth warm gradient.
- Slightly low three-quarter portrait, tight on head and shoulders.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180},{"op":"inflate","amount":0.012},{"op":"round","amount":0.5}]
```

### Avoid

- Perfectly smooth hard-edged shapes.
- Uniform fibre length.
- Specular highlights on fibres.
- Tiny faces without shell LOD.

## lowpoly: Low poly

Faceted flat colour: two tones per surface split by a hard terminator and hard self-shadows.

### Geometry

- Segments `lowpoly`, normals `facet`, roundness 0.05, bevel radius 0, smallest feature 0.04.
- Separate parts: yes.
- Large readable planes: 300-1500 triangles per character, limbs as 6-8 sided prisms, heads as 8-12 sided low spheres.
- Normals strictly faceted (no smoothing groups).
- Keep parts separated (head, torso, arms) so self-shadows read and joints bend on rigid pivots.
- Light-coloured parts need a visible shade tone: avoid pure white.
- Adapting existing geometry: simplify to about 400 triangles per mesh (a character keeps its skin/outfit groups), then facet; the style keeps faceted meshes' own faces. Smooth meshes left unadapted get coarse shader facets instead.

### Palette

- At most 12 colours. Built-in palettes: `lowpoly-6`.
- Two tones per surface; ground lit tone equals the background grey, shade about 12% darker.

### Scene

- Perspective 85 mm, elevation 20 deg, azimuth 30 deg, margin 0.2.
- Ground: a plain plane catching the hard shadow in the same two tones. Background: plain light grey.
- Longer lens (fov 25-35) or orthographic, three-quarter view slightly above eye level; frame the full body with generous empty space.

### Adapt ops (`--adapt`)

```json
[{"op":"simplify","triangles":400},{"op":"facet"}]
```

### Avoid

- Smooth normals, specular and gradients.
- Coplanar faces (z-fighting reads as noise).
- Tiny shadow-casting details (speckle).

## gradient: Gradient

Hand-painted gradients: hue-shifted top-to-bottom ramps and soft blob shadows.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## poster: Poster

Hard-edge painting: three flat tones per hue on canvas, no gradients, no outlines.

### Geometry

- Segments `lowpoly`, normals `facet`, roundness 0.1, bevel radius 0.008, smallest feature 0.02.
- Separate parts: yes.
- Hard-surface, low-poly, chunky objects: straight planes, rounded parts as 12-20 sided prisms.
- A single chamfer (1 segment) so edges create a thin lighter tone strip.
- Each part a separate colour so palette assignment is clear; no screws or labels unless bold.

### Palette

- At most 17 colours. Built-in palettes: `poster-5x3`.
- 5 hues x 3 tones plus black; one hue per object, cream for neutrals; adjacent faces differ in tone, adjacent objects differ in hue.

### Scene

- Perspective 35 mm, elevation 30 deg, azimuth 35 deg, margin 0.04.
- Ground: none, or a black plane. Background: black or cream.
- Three-quarter high angle or axonometric, a tight crop filling the frame with overlapping objects.

### Adapt ops (`--adapt`)

```json
[{"op":"facet"},{"op":"snapColors","palette":"poster-5x3"}]
```

### Avoid

- Gradients and ambient occlusion.
- Outlines and specular.
- Smooth normals and soft shadows.
- Too many hues per object.

## riso: Riso

Two to four spot inks with halftone and stipple shade, overprint and misregistration on paper.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.5, bevel radius 0.02, smallest feature 0.04.
- Separate parts: yes.
- Simple graphic rounded shapes with strong silhouettes, 1-3k triangles per object; shading becomes dot density.
- Split objects by ink assignment (which ink fills which part).
- Use big soft lighting gradients so the dot screen has something to modulate.

### Palette

- At most 4 colours. Built-in palettes: `riso-coral-navy-plum`, `riso-blue-yellow-red`, `riso-teal-orange-black`.
- 3-4 inks at most; overlaps provide extra colours.

### Scene

- Orthographic, elevation 25 deg, azimuth 30 deg, margin 0.12.
- Ground: none, or a cast shadow printed in the darkest ink. Background: paper colour only.
- Flat frontal or three-quarter view, centred, margins around.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":60},{"op":"snapColors","palette":"riso-coral-navy-plum"}]
```

### Avoid

- Realistic AO and specular.
- Many ink colours.
- High-resolution smooth gradients.
- Dot cells below 4 px.

## ink: Ink

Paper and one ink: thin outlines, solid ink shade and cast shadows, misregistered print on grainy paper.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.2, bevel radius 0.01, smallest feature 0.015.
- Separate parts: yes.
- Hard-surface parts with consistent bevels (0.5-1.5% of the part size, 1-2 segments) so edges catch an outline and a highlight sliver.
- Cylinders 24-32 segments, smooth along the sweep and split at the cap edges.
- Flat panels as separate bodies so id edges draw the panel lines.

### Palette

- At most 2 colours. Built-in palettes: `ink-brown`.
- Paper plus one ink.

### Scene

- Orthographic, elevation 35.264 deg, azimuth 45 deg, margin 0.1.
- Ground: white plane with ink shadow only. Background: paper.
- Isometric (45, 35.264) or cabinet oblique projection; no depth of field.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":30},{"op":"snapColors","palette":"ink-brown"}]
```

### Avoid

- Gradients and specular.
- Colour variety.
- Perspective.
- Soft shadows.

## duotone: Duotone

Clay render mapped to two colours, with ambient occlusion, a thin line and halation.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## hatch: Hatch

Flat fills and bold outlines with engraved hatch and cross-hatch in the shade, on cream paper.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.35, bevel radius 0.015, smallest feature 0.025.
- Separate parts: yes.
- Clean exaggerated forms with consistent, unstretched UVs (hatching follows UV); 2-8k triangles per character.
- Smooth normals on organic surfaces so the terminator is a clean curve; hard edges only where the real object has them.
- Separate cloth, skin and hair materials so each gets its own hatch angle (15, 60, 105 degrees).

### Palette

- At most 6 colours. Built-in palettes: `hatch-comic`.
- Flat saturated fills, 4-6 colours, black ink.

### Scene

- Perspective 65 mm, elevation 10 deg, azimuth 30 deg, margin 0.1.
- Ground: plane with hatched shadow. Background: paper or flat colour with halftone vignette.
- Low-ish dramatic angle (fov 30-40), strong key, clear silhouettes.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":40}]
```

### Avoid

- Soft gradients and specular.
- Hatch thinner than 1.2 px.
- Many light sources (the hatch tone turns to mush).

## wire: Wire

Duotone: a solid ink fill with the mesh edges drawn as thin lines in the background colour.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.2, bevel radius 0.01, smallest feature 0.03.
- Separate parts: yes.
- Each part a separate, closed, tidy quad mesh: an all-quad grid of 6-24 segments per face gives a legible wire.
- Bevels with 2 segments, cylinders 24-32 sides with even rings.
- Keep wire density uniform (8-20 px cell spacing at output): subdivide large flat panels, do not over-subdivide small parts.
- Internal parts (PCB, battery, screws) as distinct meshes stacked in assembly order for the exploded view.

### Palette

- At most 2 colours. Built-in palettes: `wire-duo`.
- Exactly two colours plus an optional accent for one highlighted part.

### Scene

- Orthographic, elevation 30 deg, azimuth 45 deg, margin 0.2.
- Ground: none. Background: one flat saturated colour.
- Axonometric, no depth of field, centred vertical stack with generous negative space; pairs with look.explode.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":30}]
```

### Avoid

- Gradients and lighting.
- Perspective.
- Uneven wire density.
- Triangle diagonals in the quad wire.
- Shadows.

## hologram: Hologram

Glowing fresnel edges, scanlines, flicker and glitch slices, with bloom on a dark grid.

### Geometry

- Segments `smooth`, normals `smooth`, roundness 0.4, bevel radius 0.01, smallest feature 0.02.
- Separate parts: no.
- A closed surface-rich shape (knots, crystals, character scans) with 20-100k triangles for smooth fresnel and ripples.
- Smooth normals (faceted normals show as fresnel facets).
- Glitch slices need at least 100 vertical rings; an optional inner mesh at 0.9 scale adds depth.

### Palette

- At most 4 colours. Built-in palettes: `hologram-cyan`.
- One hue (cyan, green or magenta) plus a white-hot highlight.

### Scene

- Perspective 50 mm, elevation -5 deg, azimuth 20 deg, margin 0.15.
- Ground: none (a faint grid floor and fog help). Background: dark.
- Slightly below the subject.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":180}]
```

### Avoid

- Opaque fill.
- Lighting-dependent shading (it is emissive).
- Dense wireframes that alias.
- Bright backgrounds (additive blending vanishes).

## nocturne: Nocturne

Night gradient: forms glow from the waterline up under a starry sky.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.3, bevel radius 0.01, smallest feature 0.01.
- Separate parts: no.
- The style keeps the authored materials: model what the object needs, with no style-specific constraints.

### Palette

- At most 16 colours. Built-in palettes: `illustration`.
- Keep the authored colours.

### Scene

- Perspective 50 mm, elevation 25 deg, azimuth 35 deg, margin 0.12.
- Ground: as authored. Background: as authored.
- Nothing is forced; the scene lighting and environment apply.

### Adapt ops (`--adapt`)

None.

### Avoid

- Starting a style-specific adaptation: pick another style first.

## ocean: Ocean

Objects afloat on an animated sea with sun glint and reflections under an open sky.

### Geometry

- Segments `medium`, normals `smooth`, roundness 0.5, bevel radius 0.02, smallest feature 0.03.
- Separate parts: no.
- The water plane is built by the style; model floating objects with their waterline slightly overlapping the surface (foam comes from the depth difference).
- Boats and rocks as closed, simply shaped hulls.

### Palette

- At most 6 colours. Built-in palettes: `ocean-teal`.
- Deep teal or navy water, warm sun, desaturated sky.

### Scene

- Perspective 35 mm, elevation 10 deg, azimuth 30 deg, margin 0.1.
- Ground: the animated water plane. Background: sky.
- Low camera (3-15 degrees above the horizon) for long glints, horizon at the upper third; sun at 2-30 degrees elevation.

### Adapt ops (`--adapt`)

```json
[{"op":"smooth","creaseAngle":40}]
```

### Avoid

- A near-white sun over flat-coloured water (blows out; use an exposure of 0.1-0.5).
- Visible normal-map tiling.

## Built-in palettes

Names for `adapt` `snapColors` and `kit.palette(style)`.

| Name | Colours |
| --- | --- |
| `illustration` | `#7982FF` `#B5BFFF` `#FFB59E` `#C17F6B` `#B8CDA1` `#809E5C` `#E4DAC0` `#A69050` `#CDBDFF` `#9687C3` `#F4F1ED` `#FFFFFF` `#E5E2DE` `#59534D` `#100A06` |
| `lineart-blue` | `#FFFFFF` `#2B50D8` `#F2B632` `#E8503A` `#38A88A` `#8C6BD8` `#6FB7E9` `#F29BB5` |
| `grain-poster` | `#D7261E` `#F6EFE2` `#141414` `#E3A586` `#2F4B8E` `#F2B632` |
| `toon-6` | `#E85D4A` `#F2A541` `#F4D35E` `#5DB483` `#4A8FE7` `#7B5EA7` |
| `pixel-16` | `#14121C` `#3B3A5A` `#6E6C8E` `#B4B2CE` `#F4F1E8` `#9B2C3A` `#E0533F` `#F29A4B` `#F4D35E` `#7FB05A` `#2F7D5B` `#2B5C8A` `#4F9DD9` `#7E5FA8` `#C98BB9` `#8A5A3C` |
| `retro-16` | `#101010` `#4A4A4A` `#8C8C8C` `#D8D8D8` `#7A1F1F` `#C0452B` `#E39A3B` `#E8D36A` `#4C7A34` `#9CB85A` `#2D5C7A` `#6FA8C9` `#5B3A7A` `#B07AB8` `#6B4A2B` `#C9A27A` |
| `pc98-16` | `#000000` `#FFFFFF` `#2A2A66` `#5A5AD0` `#B02A2A` `#FF6A6A` `#2A7A2A` `#7AE07A` `#B0702A` `#FFC07A` `#702A7A` `#E07AE0` `#2A7A7A` `#7AE0E0` `#7A7A7A` `#C0C0C0` |
| `subsurface-warm` | `#F2B8A0` `#E08A6E` `#B8553F` `#FFE3C8` `#6B2E2A` |
| `vinyl-coral` | `#FF6F59` `#F5C6A5` `#7A4B3A` `#FFFFFF` `#2B2D42` `#FFD3C9` |
| `pastel-clay` | `#F4C7C3` `#F6DDB4` `#D9E6B8` `#BFE3DC` `#C9C3EE` `#EAD3E8` `#E7E1DA` |
| `felt-warm` | `#E9B48E` `#8A5A3C` `#4F7A4B` `#C73E3A` `#F0E1C8` `#3B2A22` |
| `lowpoly-6` | `#D9D9D9` `#C7C7C7` `#E4572E` `#A63A1F` `#F2B632` `#B8801A` `#3FA796` `#277367` `#4F7BFF` `#2D4BB0` `#7D5BD6` `#4F3592` |
| `poster-5x3` | `#FF6B4A` `#D6401F` `#8E2410` `#FFC83D` `#E39A0B` `#9A6204` `#3FC1A5` `#1F8F7A` `#0F5B4E` `#4F7BFF` `#2B4FD6` `#1A2F8A` `#C06BFF` `#8F3FD6` `#5A2090` `#141414` `#F4ECDC` |
| `riso-coral-navy-plum` | `#F4EFE6` `#FF6F61` `#1F2A5C` `#7A3B69` |
| `riso-blue-yellow-red` | `#F4EFE6` `#2B50D8` `#FFD23F` `#E8503A` |
| `riso-teal-orange-black` | `#F4EFE6` `#1E9C8F` `#FF8A3D` `#1A1714` |
| `ink-brown` | `#F3ECDD` `#3A2A1E` |
| `hatch-comic` | `#F2E8CF` `#1A1714` `#D64933` `#2E86AB` `#F6AE2D` `#6B9080` |
| `wire-duo` | `#E3E021` `#2E3324` |
| `hologram-cyan` | `#0A1A24` `#00E5FF` `#7FF6FF` `#FFFFFF` |
| `ocean-teal` | `#0B3C5D` `#1D7A8C` `#A8D5E2` `#FFF1D0` `#F2A65A` `#9AA7B0` |
