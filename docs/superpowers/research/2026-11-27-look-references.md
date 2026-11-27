# Look references: analysis and decision table

Date: 2026-11-27. Scope of the look work that follows the systems design (`docs/superpowers/specs/2026-11-27-systems-design.md`, Phase 10) and of the reference-derived looks built before it.

Inputs, all third-party artworks kept out of git and used only for side-by-side comparison:

- `docs/references/shaders/`: thirteen images from the maintainer's board "Shaders" (S01 to S13 below, in file order).
- `docs/references/characters/`: thirteen character references in six families plus a modular head sheet (C01 to C13).
- The twenty styles of Phase 7, rendered fresh on 2026-11-27 before any change.

A look is judged as a whole: material, light composition, ground and shadow, background, camera and post. Every look must hold on a code-modelled prop with per-part colours, a skinned animated character, a textured GLB and a multi-object scene.

## 1. How to read a reference

Each analysis answers the same questions, because each one becomes parameters:

- **Light**: key, fill and rim directions, hardness, colour temperature, ambient level, the shadow's type and colour, and what the terminator does (gradient, hard step, broken edge).
- **Surface**: how albedo is treated (kept, tinted, ignored), gradients, texture or grain and its scale, specular, edge and outline treatment.
- **Colour**: palette size, hue relationships, value structure, and how the object colours sit against the background.
- **Ground and background**: solid, gradient, environment, floor, contact or cast shadow.
- **Camera**: projection, focal length, angle, depth of field.
- **Post**: grain, bloom, pixel grid, aberration.

## 2. The thirteen board images

### S01 `01-pin-5015`: blocky low-poly figure under a clear sky

- **Light.** One hard sun from the upper left front (about azimuth -40°, elevation 55°). The sky fill is strong: a facet turned away keeps about three quarters of the lit value and leans cooler. There is no gradient inside a facet and no ramp either: each facet takes one tone from its own N·L, so the number of tones is the number of orientations. The ground shadow is a single lavender shape with a slightly soft edge. No specular.
- **Surface.** Flat albedo per part, no texture, no outline. Chunky bevel-free volumes; small parts (buckles, soles) are separate blocks in their own colour.
- **Colour.** Eight hues, earthy and mid-dark (brown coat, navy trousers and cap), with two warm accents (yellow shirt, orange and red boots). The figure is darker than everything around it, so the silhouette reads first.
- **Ground and background.** Flat light sky blue over about 88% of the frame and a white ground with the horizon near the feet. The shadow is lavender, the sky colour multiplied into white, never grey.
- **Camera.** Perspective, 50 to 85 mm, slightly below eye level, which lowers the horizon and makes the figure tall.
- **Post.** None.

### S02 `02-pin-5014-video`: gouache figure, warm light and violet shade

- **Light.** A warm key from the upper right front. Shade is not a darker albedo: it is a saturated violet-blue, the complement of the light. Each surface shows three zones: lit (albedo pulled toward warm yellow and lighter), base, and shade (albedo pulled toward violet). The terminator is hard but broken into rectangular dabs: patches of the lit colour sit inside the shade and patches of shade inside the light, aligned with the form like palette-knife strokes. The ground shadow is a flat periwinkle shape. No specular.
- **Surface.** Flat gouache planes on low-poly geometry, plus painted patches that do not follow the geometry. No outline. Fine paper grain and a slight softness over everything.
- **Colour.** A triad: violet-blue, warm yellow and coral, over brown skin. The white shirt works as a canvas for both light colours (yellow where lit, lilac in shade). Nothing is neutral grey.
- **Ground and background.** Warm off-white with a rounded lavender-grey panel behind the figure, close in value to the background, so the figure separates by saturation, not by contrast. No floor: the shadow sits on the background colour.
- **Camera.** Perspective, long lens, eye level, full figure.
- **Post.** Grain and a light bloom.

### S03 `03-pin-5013`: isometric pixel-art props

- **Light.** The pixel-art convention of three faces: top lightest, left mid, right dark, light from the upper left. Curved things get a ramp of two or three steps. Shade shifts hue (orange goes to red-brown, then plum), it is not the same hue darker. No cast shadow on the ground.
- **Surface.** Flat colour cells in ramps of three or four values per hue. A one-pixel outline in near-black navy on the silhouette, darker-hue lines for interior edges, and a one-pixel light line on top front edges. No dither.
- **Colour.** About thirty-two coordinated colours at mid saturation; each object uses one or two hues and a neutral. The background is a warm taupe at mid value, so both the white machine and the dark kettle read.
- **Ground and background.** Solid taupe, no ground.
- **Camera.** Orthographic, two-to-one pixel isometric (azimuth 45°, elevation 30°).
- **Post.** Nearest-neighbour pixel grid, no anti-aliasing.

### S04 `04-pin-5012`: monochrome isometric line illustration

- **Light.** None. The only "shade" is solid black where a volume is open or turned under (table undersides, stool interiors, fan blades), and a black slab under the base that works as an offset block shadow. A few surfaces carry a regular dot pattern.
- **Surface.** Pure white fill and one black line of constant width (about 2 px at 1400 px wide) for silhouettes and interior creases alike.
- **Colour.** Three values: white, black and a mid-grey background. The object is the lightest thing in the frame.
- **Ground and background.** Solid grey, no ground.
- **Camera.** Orthographic true isometric, tall frame.
- **Post.** None; vector-crisp.

### S05 `05-pin-5011`: vector realism with screentone

- **Light.** A hard key from the upper right back gives crisp shadow shapes. A second, soft light draws smooth gradients across each form. Highlights are hard-edged near-white shapes whose edges dissolve into halftone dots (a screen of about 6 px pitch). Shadows are stacked flat shapes that multiply down to near black.
- **Surface.** Smooth gradients under a fine sand grain, stronger in the mid-tones. Halftone and coarse stipple appear only in transition zones: the edge of a highlight, the penumbra of a shadow. No outline.
- **Colour.** Muted warm greys and mauves, deep green-black shadows, and three small saturated accents (red, blue, ochre). About 60% of the frame is dark.
- **Ground and background.** The environment itself, dark.
- **Camera.** Wide angle (about 24 mm), from high above with strong convergence, cropped tight.
- **Post.** Grain, and faint prismatic streaks like a light leak.

### S06 `06-pin-5010`: dry-brush gouache with a coloured line

- **Light.** A low hard sun from the right back. Long cast shadows fall across the ground in a cool dark blue-violet. Each plane has two tones, lit and shade, with no gradient; the edge between them, and the edges of highlights, are dry-brush: chalky streaks along the stroke and speckle where the paint thins.
- **Surface.** Flat colour with a dry-brush overlay on lit areas. A dark maroon hand-drawn line, 2 to 4 px, slightly wobbly and not always closed; cream highlight lines where an edge catches the sun.
- **Colour.** Orange and yellow against blue (sky and shadows), with pink-mauve neutrals and one small saturated pink.
- **Ground and background.** A sky gradient, paler toward the horizon.
- **Camera.** Wide angle (about 20 mm), eye level, one-point perspective.
- **Post.** Paper grain.

### S07 `07-pin-5009`: blue construction sketch

- **Light.** An implied key from the upper right front, drawn with three values of one ink: paper white on faces toward the light, a 30% tint on top faces, a 55% tint on faces away from it. Cast shadows are flat mid-blue shapes under the volumes.
- **Surface.** Flat tint fills that do not register exactly with the lines. The line is one cobalt ink with three weights: a heavy silhouette (5 to 6 px at 1000 px wide), thinner interior lines (2 px) and hairline construction lines that overshoot corners and cross the volume as guides.
- **Colour.** One hue and paper.
- **Ground and background.** White paper, no floor.
- **Camera.** High three-quarter view with some convergence, like a design sketch.
- **Post.** None; a slight wobble in the line.

### S08 `08-pin-5008`: clay render in two colours

- **Light.** One hard sun from the upper left front, long crisp shadows, strong ambient occlusion in corners and at contacts. The image is a gradient map of luminance: navy, then teal-grey, then cream. Round objects keep a soft Lambert terminator; the far wall darkens with distance.
- **Surface.** Uniform matte clay with no albedo. A thin navy line on silhouettes and creases. Fine grain.
- **Colour.** Cream and navy only. The background is darker than everything in the diorama, so the diorama glows.
- **Ground and background.** Flat navy with a vignette that lightens around the object (halation).
- **Camera.** Near-orthographic isometric, a cutaway room.
- **Post.** Grain, vignette, halation, a slight chromatic aberration toward the edges.

### S09 `09-pin-5007`: night island

- **Light.** Almost none. Forms are shaded by a vertical gradient, bright mint at the waterline and navy with height, plus atmospheric perspective: distant spires fade into the sky. Faces turned up are slightly lighter.
- **Surface.** Flat low-poly gradients, no outline. Small emissive magenta dots with a glow and a glowing white waterline.
- **Colour.** Analogous teal, mint and navy with one complementary accent (magenta, under 1% of the area). The lightest area is at the bottom centre and the darkest at the top: a footlight composition.
- **Ground and background.** A vertical gradient from navy to teal with a star field, and water that mirrors the island, blurred and faded.
- **Camera.** Orthographic or long lens, high three-quarter view.
- **Post.** Bloom on emissives and on the waterline.

### S10 `10-pin-5006`: toy props on a sand floor

- **Light.** A large soft key from the upper left back with a wide penumbra, warm white. The floor bounces strongly: shadow sides stay bright and pick up the beige. Ambient occlusion at contacts. Broad soft speculars on plastic (roughness 0.4 to 0.5).
- **Surface.** Smooth plastic with big bevels and clean saturated albedo, no texture, no outline.
- **Colour.** A full toy palette at high saturation on a desaturated pinkish beige whose value is close to the objects' light sides: low contrast, friendly. Shadows are warm brown, the floor colour multiplied, never grey.
- **Ground and background.** A floor in the background colour with no horizon, with a few scattered pebbles for scale.
- **Camera.** High three-quarter view (about 40°), long lens, catalogue layout.
- **Post.** None visible.

### S11 `11-pin-5005`: hand-painted tree set

- **Light.** A soft top light. Shading is a painted ramp, not physical falloff: light at the top, dark underneath, with a hue shift (orange to magenta, cyan to violet, green to teal). A faint bounce lights the lower edges. Shadows are soft dark ellipses directly under each object.
- **Surface.** Matte, smooth normals. The albedo is already a vertical gradient per object (a crown goes yellow to orange).
- **Colour.** A rainbow of saturated hues on a mid-dark warm brown floor; brown is the neutral that lets every hue read.
- **Ground and background.** A brown floor that fills the frame.
- **Camera.** About 35° elevation, medium perspective.
- **Post.** None.

### S12 `12-pin-5004`: greyscale layout drawing

- **Light.** A sun from the upper left, drawn as flat greys: white on lit faces, light grey on shade faces, mid grey on the road, and cast shadows as a slightly darker flat grey with a crisp edge.
- **Surface.** Flat fills and a thin dark-grey line (about 1.5 px at 1000 px wide), uniform, slightly hand-drawn, with no heavier silhouette.
- **Colour.** Neutral greys and a white sky.
- **Camera.** Wide angle (about 24 mm), two-point perspective at eye level.
- **Post.** None.

### S13 `13-pin-5002`: brush-stroke shader

- **Light.** A key from the upper left through a three-step ramp (highlight tint, base, shade). The band edges are bristle streaks: the shading normal is perturbed by a stretched noise so the terminator sweeps along the form. Shade is darker and hue-shifted (green toward teal, red toward magenta); the highlight is lighter and warmer. A thin light line runs along silhouette edges.
- **Surface.** Matte paint, strokes at about one sixth of the object size, anisotropic.
- **Colour.** Candy pastels on a dark warm-grey gradient.
- **Camera.** Perspective, close.
- **Post.** None.

## 3. The character families

| Family | Refs | Light and shade | Surface and line | Colour and background | Camera |
|---|---|---|---|---|---|
| Flat vector, thin outline | C01, C09 | Unlit. Depth comes from overlap, from a darker flat tone on the far limb, and from a grey ellipse on the ground | Flat fill per part, one thin line (about 1 px at 1200 px wide) in near black, patterns (stars, flowers, waves) as flat shapes inside a part | Eight to ten saturated colours plus a range of skin tones on a pale or saturated solid | Isometric (C01) or flat frontal with a low angle (C09) |
| Outline with selective fill | C02, C03, C13 | Unlit | A part is one of: line only (paper shows through), flat colour, solid black. Dot or cross patterns stand for knit. Open lines are allowed | One or two colours plus black on white or a pale solid; coloured confetti shapes or a square behind the figure | Flat frontal orthographic |
| Bold exaggerated vector | C04 | Unlit, with a black block shadow that makes a second tone on shoes and under volumes | Heavy even line (about 3 px at 1080 px wide), flat fills, stripes that follow the limb | Three colours plus black and white on a saturated solid | Side view, frozen stride |
| Geometric with grain | C05, C11 | A soft key from above and to one side; smooth broad gradients inside each form, no cast shadow except soft contact darkening | Airbrush stipple that is densest in the shade and breaks the silhouette edge itself (C05), or a fine even tooth (C11); no outline | Four to six colours, one deep (navy or black) and one warm accent, on a deep blue sky or paper white | Low camera and wide lens (C11), low portrait (C05) |
| Mixed materials | C06, C07, C08 | Hard sun and a clear sky (C07), a soft studio key (C06), or black with emissive rims (C08) | Several materials on one figure: smooth clay skin, flock, knit, tile mosaic, straw or tinsel, glossy plastic, glass, neon | Saturated; the background is a single deep field (sky blue, black) or a blurred painting | Portrait, 85 mm, shallow depth of field |
| Clay puppet | C12 | A large soft key from the upper left, soft contact shadow | Matte clay skin, knit cardigan, corduroy trousers, woven upholstery, wool hair | Pastel teal field in the garment's own hue family, cream and ochre accents | Miniature studio, long lens, shallow focus |

C10 (modular heads) asks for no look of its own: flat fill with a medium line (the first family), swappable parts.

## 4. Decision table

Rule used: a reference whose technique is new gets a new look id. A reference that an existing look already draws with different numbers evolves that look, and its numbers are stored as a **preset** of the look (`StyleDef.presets`: a named set of `look.params`), so each reference is one step away. Two references share one look when one material and one post chain draw both and only parameters differ.

| Ref | Decision | Look | What it takes |
|---|---|---|---|
| S01 | Evolve an existing look | `lowpoly`, preset `sky` | Tone mode per facet (Lambert per face, cool fill) beside the two-tone mode; a floor with a horizon in its own colour; a tinted soft ground shadow; finish the inherited facet gaps |
| S02, S13 | One new look for two references | `paint` (default S02), preset `strokes` (S13) | Both step the light into bands whose edges are displaced by a brush field and shift hue between bands. S02 uses rectangular dabs, a warm light colour and a violet shade; S13 uses bristle streaks, a three-step ramp and a silhouette rim. The difference is the brush shape, the tone colours and the backdrop: parameters |
| S03 | New look | `sprite` | Three flat tones per hue chosen by face orientation with a hue shift, palette quantisation, a dark one-pixel silhouette line with lighter inner lines, taupe field, isometric pixel grid. `pixel` stays what it is: the three.js pixelation reference (lit PBR under a pixel pass) |
| S04 | Evolve an existing look | `lineart`, preset `mono` | The default stays the blue isometric line art of Phase 7. New: source luminance maps to white, a dot screen or solid ink, so a part painted dark prints black; a block shadow in solid ink |
| S05 | New look | `screentone` | Smooth gradient plus hard shadow shapes, hard highlights with a halftone falloff, stipple in the penumbra, sand grain, prismatic streaks |
| S06 | New look | `drybrush` | Two flat tones with a dry-brush edge, cool hue-shifted shadows, a coloured wobbly line, cream edge highlights, sky gradient |
| S07, S12 | One new look for two references | `sketch` (default S07), preset `layout` (S12) | Both draw tint fills of one ink under a hand-drawn line and flat cast shadows. S07 adds line weights and construction lines that overshoot; S12 is a thin even grey line with grey fills. Ink colour, weights and overshoot are parameters |
| S08 | New look | `duotone` | A clay render through a two-colour gradient map with ambient occlusion, a thin line, halation, vignette and grain |
| S09 | New look | `nocturne` | Height gradient with atmospheric fade, emissive accents, star field, mirrored water with a glowing waterline, bloom. It shares the gradient surface with `gradient` |
| S10 | Evolve an existing look | `vinyl`, preset `toybox` | `vinyl` already is smooth plastic under a large soft key. New: a floor in the background colour, a warm tinted shadow, a floor bounce, no backdrop gradient, no subsurface glow |
| S11 | New look | `gradient` | Per-object top-to-bottom ramp with hue shift, a faint bounce from below, soft ellipse shadows on a coloured floor |
| C05, C11 | Evolve an existing look | `grain`, presets `airbrush` (C11) and `stipple` (C05) | `grain` keeps the poster of Phase 7 as its default. New: stipple that erodes the silhouette edge, an even paper tooth, soft contact darkening without a cast shadow, a sky gradient or paper field |
| C01, C09, C10 | Phase 10, graphic family | `flat` | Unlit flat fill, constant-width line with inner creases, ellipse ground shadow, patterns as base colour |
| C02, C03, C13 | Phase 10, graphic family | `flat` with per-part modes | A part is filled, line only or black; needs surfaces per part |
| C04 | Phase 10, graphic family | `flat`, preset `bold` | Heavy line and a two-tone block shadow |
| C06, C07, C08 | Phase 10, physical family | new surfaces on a physical stage | Knit, woven cloth and corduroy, flock, mosaic tiles, straw or tinsel, glossy plastic, glass, neon with bloom, mixed per part |
| C12 | Phase 10, physical family | `clay` stage with surfaces per part | Clay skin, knit, corduroy, woven cloth |

Inherited from Phase 7 and part of this scope: the felt close-up (fibre length capped in output pixels, soft tips, a grazing-angle fade) and the remaining low-poly gaps (corner steps where the terminator crosses the quad cells, self-shadow slivers on the adapted character).

Why the merges hold:

- **S02 with S13.** Remove the brush field and both become the same stepped, hue-shifted ramp. The brush field is one function with a shape parameter (cell dabs or stretched streaks). A material that draws one draws the other.
- **S07 with S12.** Both are the same four layers: paper, tint fills by face orientation, flat cast shadow, line. S12 is S07 with the weights flattened, the overshoot at zero and a grey ink.
- **S09 with S11** share a surface (a ramp along the up axis with a hue shift) but not a stage: one is a lit daytime catalogue on a floor, the other an emissive night scene over water with stars and bloom. They are two looks over one surface module, which is the split Phase 10 makes general.

Why the rest stay apart:

- `sprite` is not `pixel` with other numbers: `pixel` lights a PBR material and pixelates it; `sprite` picks flat tones before the grid and draws its own outline in grid pixels.
- `drybrush` is not `paint`: it has a line, two tones and a textured edge, where `paint` has no line and breaks the terminator into dabs of both tones.
- `duotone` is not `ink`: `ink` prints a hard two-value image; `duotone` keeps the full tonal range of a soft render and recolours it.

## 5. Art-direction notes per look

These go into `skills/zee-style` with each look.

| Look | Colour composition | Background and ground | Camera |
|---|---|---|---|
| `lowpoly` / `sky` | Mid-dark earthy parts with one or two warm accents; keep the figure darker than the field | Light sky blue over a white floor, horizon low; the shadow is the sky colour on white | 50 to 85 mm, slightly below eye level |
| `paint` | Three hue families at most; let the light and the shade bring the second and third colour. White parts are welcome: they show both | Warm off-white, optionally a pale panel close in value | Long lens, eye level |
| `paint` / `strokes` | Candy pastels | Dark warm-grey gradient | Close, perspective |
| `sprite` | One or two hues and a neutral per object; avoid pure white and pure black fills | Mid-value warm taupe | Orthographic, azimuth 45°, elevation 30° |
| `lineart` / `mono` | Paint parts black where the volume opens; mid greys become dots | Mid grey | Orthographic isometric |
| `screentone` | Muted neutrals with two or three small saturated accents; keep more than half of the frame dark | Dark, from the scene itself | 24 mm from above, cropped tight |
| `drybrush` | A complementary pair (orange against blue) and warm neutrals | Sky gradient | 20 to 28 mm, eye level |
| `sketch` | One ink | Paper white | High three-quarter view |
| `sketch` / `layout` | Greys | White | 24 mm, eye level, two-point perspective |
| `duotone` | Albedo is ignored; choose the two colours with the dark one darker than the background's centre | Darker than the darkest tone of the object | Near-orthographic isometric |
| `nocturne` | Analogous cool hues and one complementary accent under 1% of the area | Navy to teal gradient with stars, water below | Orthographic or long lens |
| `vinyl` / `toybox` | Full saturated toy palette, one colour per part | Desaturated warm beige floor close in value to the light sides | Long lens, about 40° elevation |
| `gradient` | Any saturated hue; every object carries its own ramp | Mid-dark warm brown floor | About 35° elevation |
| `grain` / `airbrush` | Four to six colours, one deep and one warm accent | Paper white or a pale sky | Low camera, wide lens |
| `grain` / `stipple` | The same, with white as a main colour | Deep blue gradient | Low portrait |

## 6. What the twenty styles of Phase 7 already cover

Rendered fresh for this study. None of the board images is reached by a style as it is; the closest are `vinyl` to S10, `lowpoly` to S01 and `lineart` to S04, which is why those evolve. Two findings apply to every style and are handled with the sheet itself:

- The contact sheet's content was too thin to judge art direction (three primitives as the scene, a small character). It now shows six cells: a street-corner scene of seven props, the walking character at full height, a stylised bust with tagged parts, the delivery box, the textured GLB and the three primitives for reading terminators.
- A look's recommended camera is part of the look. The scene cell takes its projection, angle and focal length from the look's fit data.
