# Style catalog

Generated from the style catalog by `pnpm docs:schema`. Do not edit by hand.

A style is `look.style`: a material, a light rig, a ground shadow, a background and post passes. The material layer only
reaches meshes whose object has `materials: []` (see `../SKILL.md`). Fit data per style (geometry, palette, camera):
`../../zee-style/references/styles.md`.

| Style | Name | Lights | Post passes | Shadow | Outline | Material params | Description |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `source` | Source | 0 | none | flat | on | 0 | The mesh keeps its own materials, the scene its lights and post. |
| `illustration` | Illustration | 0 | none | flat | on | 4 | Two tones, ink outlines and a flat cast shadow that take their colour from the background. |
| `lineart` | Line art | 0 | none | flat | on | 8 | Flat white fills with a single-colour ink outline, a heavier silhouette and a pale flat shadow. |
| `sketch` | Sketch | 0 | none | contact | off | 0 | One-ink construction sketch: tinted tone fills under thick-thin lines that overshoot. |
| `grain` | Grain | 2 | `grain`, `grade` | soft | off | 7 | Saturated poster gradients broken up by film grain in the shade, with a long hard shadow. |
| `toon` | Toon | 2 | `grade` | contact | on | 15 | Banded cel shading with a tinted shade, a hard highlight, a rim light and an ink outline. |
| `paint` | Paint | 0 | none | contact | off | 0 | Gouache planes with warm light, violet shade and brush-broken edges. |
| `drybrush` | Dry brush | 0 | none | contact | off | 0 | Flat gouache with dry-brush shadow edges and a coloured hand-drawn line. |
| `screentone` | Screentone | 0 | none | contact | off | 0 | Vector realism: smooth gradients, hard shadow shapes, halftone highlights and grain. |
| `pixel` | Pixel | 3 | `pixel` | soft | off | 4 | Chunky pixels with normal and depth edge highlights. |
| `sprite` | Sprite | 0 | none | contact | off | 0 | Isometric pixel-art sprite: three flat tones per hue and a dark one-pixel outline. |
| `retro` | Retro | 2 | `retro` | none | off | 7 | Low-res faceted shading with posterized colour and vertex jitter. |
| `dither` | Dither | 0 | `pixel`, `dither`, `palette`, `outline` | flat | off | 10 | Cel bands in a small fixed palette with ordered dithering. |
| `subsurface` | Subsurface | 3 | `tone`, `bloom`, `grain`, `vignette` | soft | off | 18 | Light glowing through the surface, lit from behind. |
| `vinyl` | Vinyl | 4 | `tone`, `ao`, `bloom`, `dof`, `grain`, `vignette` | soft | off | 22 | Smooth toy plastic with a soft glow and a saturated gradient. |
| `clay` | Clay | 3 | `tone`, `ao`, `bevel`, `grain`, `vignette` | soft | off | 17 | Matte pastel clay under a large soft light. |
| `felt` | Felt | 4 | `ao`, `dof`, `bloom`, `grain`, `vignette`, `tone` | soft | off | 23 | Needle-felted wool: fibre shells with flyaways, a fuzzy rim, warm soft light on a red gradient. |
| `lowpoly` | Low poly | 1 | none | soft | off | 16 | Faceted flat colour: two tones per surface split by a hard terminator and hard self-shadows. |
| `gradient` | Gradient | 0 | none | contact | off | 0 | Hand-painted gradients: hue-shifted top-to-bottom ramps and soft blob shadows. |
| `poster` | Poster | 1 | `canvas` | none | off | 11 | Hard-edge painting: three flat tones per hue on canvas, no gradients, no outlines. |
| `riso` | Riso | 2 | `screen`, `print` | flat | off | 15 | Two to four spot inks with halftone and stipple shade, overprint and misregistration on paper. |
| `ink` | Ink | 1 | `print`, `paper` | flat | on | 7 | Paper and one ink: thin outlines, solid ink shade and cast shadows, misregistered print on grainy paper. |
| `duotone` | Duotone | 0 | none | contact | off | 0 | Clay render mapped to two colours, with ambient occlusion, a thin line and halation. |
| `hatch` | Hatch | 2 | `paper` | soft | on | 15 | Flat fills and bold outlines with engraved hatch and cross-hatch in the shade, on cream paper. |
| `wire` | Wire | 0 | `silhouette` | none | off | 11 | Duotone: a solid ink fill with the mesh edges drawn as thin lines in the background colour. |
| `hologram` | Hologram | 0 | `bloom`, `chroma`, `crt` | none | off | 23 | Glowing fresnel edges, scanlines, flicker and glitch slices, with bloom on a dark grid. |
| `nocturne` | Nocturne | 0 | none | contact | off | 0 | Night gradient: forms glow from the waterline up under a starry sky. |
| `ocean` | Ocean | 3 | `tone`, `bloom` | contact | off | 19 | Objects afloat on an animated sea with sun glint and reflections under an open sky. |

## source

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## illustration

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.shade` | Shade | number | `0.56` | 0–1 | Brightness of the shaded side relative to the base colour. |
| `material.k` | Dark mix | number | `0.36` | 0–1 | How far the shade mixes toward the background dark tone. |
| `material.tint` | Ambient tint | number | `0.5` | 0–1 | How much of the background hue tints the shade. |
| `material.softness` | Terminator softness | number | `0` | 0–1 | 0 is a one-pixel edge between light and shade. |

## lineart

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.flat` | Flat colour | boolean | `false` |  | Keep each part’s own colours (two flat tones) instead of the white fill. |
| `material.fill` | Fill | color | `"#FFFFFF"` |  | Fill of every surface in line mode. |
| `material.shadeFaces` | Shade-face tint | number | `0` | 0–1 | Line mode: pale ink tint on faces turned away from the light (0 keeps them white). |
| `material.mapAmount` | Texture | number | `0.5` | 0–1 | Line mode: how much of a texture map shows through the fill. |
| `material.terminator` | Terminator | number | `0` | -0.5–0.5 | Shifts the edge between lit and shaded faces. |
| `material.flatShade` | Flat shade | number | `0.82` | 0–1 | Flat colour: brightness of the shaded side. |
| `material.flatTint` | Flat ambient tint | number | `0.35` | 0–1 | Flat colour: how much of the background hue tints the shade. |
| `material.flatDark` | Flat dark mix | number | `0.05` | 0–1 | Flat colour: how far the shade mixes toward the background dark tone. |

## sketch

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## grain

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.softness` | Gradient softness | number | `0.3` | 0.02–2 | Width of the light-to-shade gradient around the terminator (in N·L); the rest of each side is flat. |
| `material.litGradient` | Lit gradient | number | `0.1` | 0–1 | Shading inside the lit side (0 is one flat colour). |
| `material.bias` | Gradient bias | number | `0` | -0.5–0.5 | Moves the terminator toward the light (+) or the shade (−). |
| `material.shade` | Shade | number | `0.42` | 0–1 | Brightness of the shade relative to the base colour. |
| `material.saturation` | Shade saturation | number | `0.6` | 0–1 | Extra saturation in the shade (hue-shifted, poster shade). |
| `material.dither` | Terminator stipple | number | `0.9` | 0–1 | Dissolves the terminator into grain-sized stipple (0 is a smooth gradient). |
| `material.height` | Height darkening | number | `0.2` | 0–1 | Darkens the lower part of each object (vertical gradient). |

## toon

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.bands` | Bands | number | `3` | 2–5 | Number of flat tones between the shade and the lit side. |
| `material.softness` | Band softness | number | `0.04` | 0–1 | 0 is a one-pixel edge between bands; 1 a smooth ramp. |
| `material.wrap` | Light wrap | number | `0.5` | 0–1 | Half-Lambert wrap: how far the light reaches around the form. |
| `material.threshold` | Shade threshold | number | `0.5` | 0.1–0.9 | Moves the band edges toward the lit (higher) or shaded side. |
| `material.shadeColor` | Shade tint | color | `"#8c7aa0"` |  | Multiplies the base colour in the darkest band. |
| `material.shade` | Shade depth | number | `0.85` | 0–1 | How far the darkest band goes toward the tinted shade. |
| `material.lit` | Lit brightness | number | `1.05` | 0.5–1.5 x |  |
| `material.saturation` | Shade saturation | number | `1.4` | 0.5–2 x | Saturation of the shaded tones (cel shade is usually richer than the lit side). |
| `material.specSize` | Highlight size | number | `0.12` | 0–1 |  |
| `material.specStrength` | Highlight strength | number | `0.85` | 0–1 |  |
| `material.specColor` | Highlight colour | color | `"#ffffff"` |  |  |
| `material.rimWidth` | Rim width | number | `0.4` | 0–1 |  |
| `material.rimSoftness` | Rim softness | number | `0.08` | 0–0.5 |  |
| `material.rimStrength` | Rim strength | number | `0.75` | 0–1 |  |
| `material.rimLitOnly` | Rim only toward the rim light | boolean | `true` |  |  |

## paint

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## drybrush

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## screentone

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## pixel

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.shininess` | Shininess | number | `10` | 0–100 |  |
| `material.specular` | Specular | number | `0.25` | 0–1 | Strength of the Phong highlight. |
| `material.emissive` | Self-illumination | number | `0` | 0–1 | Adds the base colour as emission (the example crystal glows). |
| `material.flat` | Flat shading | boolean | `false` |  | Faceted normals (crystals, low-poly props). |

## sprite

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## retro

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.shading` | Shading | select | `"facets"` | `facets` \| `flat` \| `smooth` |  |
| `material.snap` | Vertex snap | number | `1` | 0–1 | Vertices snap to the low-res pixel grid (the PS1 wobble when things move). |
| `material.affine` | Texture warp | number | `0.7` | 0–1 | Affine (not perspective-correct) texture mapping. |
| `material.facets` | Facet count | number | `8` | 2–32 | Latitude bands of the facet lattice (twice as many around); lower = chunkier low-poly look; even counts keep box faces exact. |
| `material.facetTone` | Facet tone variation | number | `0.06` | 0–0.3 | Flat brightness variation per facet (hand-painted low-res texture feel). |
| `material.texels` | Texel density | number | `10` | 2–64 /m | Size of the chunky surface noise that stands in for a low-res texture. |
| `material.texelNoise` | Texel noise | number | `0` | 0–0.5 | Brightness variation of object-space texels (0 = off; facets carry the variation by default). |

## dither

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.bands` | Shade bands | number | `3` | 2–3 |  |
| `material.threshold1` | Shade threshold | number | `0.35` | 0–1 | Light level below which the shade tone shows. |
| `material.threshold2` | Lit threshold | number | `0.7` | 0–1.2 | Light level above which the lit tone shows (3 bands). |
| `material.shade` | Shade tone | number | `0.42` | 0–1 | Brightness of the shade band relative to the base colour. |
| `material.mid` | Mid tone | number | `0.72` | 0–1 | Brightness of the middle band. |
| `material.shadeTint` | Shade tint | color | `"#5a3a8a"` |  | Hue the shade bands lean toward (anime shadows are cool). |
| `material.tintAmount` | Shade tint amount | number | `0.35` | 0–1 |  |
| `material.bandDither` | Band dither | number | `0.16` | 0–0.5 | Width of the dithered transition between bands. |
| `material.highlight` | Highlight size | number | `0.08` | 0–0.5 | Size of the hard white highlight shape (0 = none). |
| `material.highlightColor` | Highlight colour | color | `"#ffffff"` |  |  |

## subsurface

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.scatterColor` | Scatter colour | color | `"#ff6a3d"` |  | Colour of the light that comes through. |
| `material.scatterFromBase` | Scatter from base colour | number | `0.8` | 0–1 | 0 uses the scatter colour, 1 the hue of each part’s own colour. |
| `material.strength` | Translucency | number | `2.2` | 0–10 |  |
| `material.power` | Glow focus | number | `2.5` | 0.5–8 | Higher keeps the glow to where you look into the light. |
| `material.distortion` | Light distortion | number | `0.45` | 0–1 |  |
| `material.density` | Depth falloff | number | `1.8` | 0–10 1/m | How fast light dies inside thick parts. |
| `material.curvature` | Curvature thinning | number | `0.2` | 0–1 | How much tight curves count as thin (glow more); 0 uses only the view angle. |
| `material.maxRadius` | Max thickness radius | number | `0.5` | 0.05–3 m | Cap of the curvature-based thickness (flat faces count as this thick). |
| `material.ambient` | Ambient transmission | number | `0.12` | 0–1 |  |
| `material.wrap` | Wrap | number | `0.7` | 0–1 | How far light wraps past the terminator. |
| `material.terminator` | Terminator tint | number | `0.9` | 0–1 | Pulls the wrapped band toward the scatter colour. |
| `material.minTransmission` | Minimum translucency | number | `0.25` | 0–1 | Light that still gets through the thickest parts (flat faces, big volumes). |
| `material.band` | Scatter band | number | `1.45` | 0–4 | Brightness of the warm scattered band at the terminator. |
| `material.scatterSaturation` | Scatter saturation | number | `1.3` | 0–2 | Saturation of the scatter colour taken from each part’s colour. |
| `material.roughness` | Roughness | number | `0.38` | 0–1 |  |
| `material.specular` | Specular | number | `0.5` | 0–1 |  |
| `material.tint` | Tint | color | `"#8fd6a8"` |  | Override colour (jade by default) mixed in by Tint amount. |
| `material.tintAmount` | Tint amount | number | `0` | 0–1 |  |

## vinyl

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.roughness` | Roughness | number | `0.42` | 0–1 |  |
| `material.specular` | Specular | number | `0.55` | 0–1 |  |
| `material.sheen` | Sheen | number | `0.2` | 0–1 |  |
| `material.sheenRoughness` | Sheen roughness | number | `0.5` | 0–1 |  |
| `material.saturation` | Saturation | number | `1.05` | 0–2 |  |
| `material.wrap` | Wrap | number | `0.5` | 0–1 |  |
| `material.terminatorColor` | Terminator colour | color | `"#ff3a2e"` |  |  |
| `material.terminator` | Terminator red-shift | number | `0.55` | 0–1 | Saturated colour where light turns into shade: the soft-toy glow. |
| `material.scatterColor` | Glow colour | color | `"#ff6a5a"` |  |  |
| `material.scatterFromBase` | Glow from base colour | number | `0.5` | 0–1 |  |
| `material.strength` | Glow strength | number | `0.8` | 0–10 |  |
| `material.power` | Glow focus | number | `3` | 0.5–8 |  |
| `material.distortion` | Glow distortion | number | `0.25` | 0–1 |  |
| `material.density` | Glow depth falloff | number | `3` | 0–10 1/m |  |
| `material.curvature` | Curvature thinning | number | `0.35` | 0–1 | How much tight curves count as thin (glow more); 0 uses only the view angle. |
| `material.maxRadius` | Max thickness radius | number | `0.4` | 0.05–3 m |  |
| `material.ambient` | Ambient glow | number | `0.08` | 0–1 |  |
| `material.weaveOn` | Fabric weave on | select | `"outfit"` | `off` \| `outfit` \| `all` | Outfit slots: every material slot after the first of a multi-material mesh (a character’s clothes). |
| `material.weave` | Weave strength | number | `0.5` | 0–1 |  |
| `material.weaveScale` | Weave scale | number | `220` | 20–800 /m | Threads per metre of the mesh. |
| `material.weaveSheen` | Fabric sheen | number | `0.7` | 0–1 |  |
| `material.weaveRoughness` | Fabric roughness | number | `0.85` | 0–1 |  |

## clay

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.pastel` | Pastel | number | `0.12` | 0–1 | Lifts every colour toward white. |
| `material.saturation` | Saturation | number | `1.1` | 0–2 |  |
| `material.roughness` | Roughness | number | `0.85` | 0–1 |  |
| `material.roughnessVariation` | Roughness variation | number | `0.1` | 0–0.5 |  |
| `material.specular` | Specular | number | `0.22` | 0–1 |  |
| `material.sheen` | Powder sheen | number | `0.3` | 0–1 |  |
| `material.sheenRoughness` | Sheen roughness | number | `0.8` | 0–1 |  |
| `material.wrap` | Wrap | number | `0.4` | 0–1 |  |
| `material.wrapColor` | Terminator colour | color | `"#b9a3e6"` |  |  |
| `material.terminator` | Terminator tint | number | `0.35` | 0–1 |  |
| `material.fingerprint` | Fingerprints | number | `0.3` | 0–2 | Strength of the hand-made surface bump. |
| `material.fingerprintScale` | Fingerprint scale | number | `60` | 5–400 /m |  |
| `material.wobble` | Wobble | number | `0.5` | 0–2 | Large soft dents. |
| `material.wobbleScale` | Wobble scale | number | `4` | 0.5–30 /m |  |
| `material.micro` | Micro grain | number | `0.35` | 0–2 |  |
| `material.microScale` | Micro grain scale | number | `180` | 20–1000 /m |  |
| `material.unevenness` | Colour unevenness | number | `0.04` | 0–0.3 |  |

## felt

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.length` | Fibre length | number | `0.03` | 0–0.1 | Fuzz height as a fraction of the object radius. |
| `material.density` | Fibre density | number | `120` | 40–800 | Fibres across one object radius. |
| `material.thickness` | Fibre thickness | number | `0.62` | 0.05–1 | Fibre root width as a fraction of its cell. |
| `material.flyaway` | Flyaways | number | `0.05` | 0–0.3 | Share of fibres that grow long and thin. |
| `material.flyawayLength` | Flyaway length | number | `1.7` | 1–6 x | Flyaway length relative to the fibre length. |
| `material.clumping` | Clumping | number | `0.6` | 0–1 | Fibres gather into tufts that share length and lean. |
| `material.jitter` | Direction jitter | number | `0.85` | 0–1 | How far each fibre leans away from the normal. |
| `material.flow` | Fibre flow | number | `0.45` | 0–1 | Fibres lie along a swirling direction field instead of standing up. |
| `material.swirl` | Swirl scale | number | `5` | 0.2–10 | Frequency of the fibre direction field (swirls per object radius). |
| `material.curl` | Curl | number | `0.8` | 0–1.5 | Fibres bend along their length; flyaways curl most. |
| `material.sway` | Flyaway sway | number | `0.15` | 0–1 | Slow drift of the flyaways with the stage time. |
| `material.silhouette` | Silhouette boost | number | `0.8` | 0–4 | Longer fuzz where the surface turns away from the camera. |
| `material.partCap` | Part size cap | number | `0.2` | 0.01–0.5 | Fuzz never exceeds this fraction of a part’s size. |
| `material.shells` | Shell count | number | `0` | 0–64 | 0 follows the quality (12 / 24 / 48). |
| `material.rootShade` | Root shade | number | `0.18` | 0–1 | Darkening of the fibres toward their roots. |
| `material.variation` | Colour variation | number | `0.14` | 0–0.5 | Mottled light/dark and warm/cool patches. |
| `material.streaks` | Fibre streaks | number | `0.25` | 0–1 | Matted fibre texture in the albedo. |
| `material.strandContrast` | Strand contrast | number | `1.3` | 0–1.5 | Brightness and normal variation per matted strand. |
| `material.strandScale` | Strand scale | number | `0.6` | 0.25–4 | Width of the surface strands relative to the fibre density. |
| `material.rim` | Fuzz rim | number | `0.7` | 0–2 | Soft view-dependent brightening (sheen) at grazing angles. |
| `material.rimWidth` | Fuzz rim width | number | `0.45` | 0.05–1 |  |
| `material.sheen` | Fuzz colour | color | `"#fff0e4"` |  | Tint of the rim, mixed with the wool colour. |
| `material.wrap` | Wrap diffuse | number | `0.55` | 0–1 | Light wraps past the terminator (no black shade on wool). |

## lowpoly

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.threshold` | Terminator | number | `0.1` | -0.5–0.6 | N·L where light turns to shade; higher moves the terminator toward the light. |
| `material.strength` | Shade strength | number | `1` | 0–1 | 0 shows the lit tone everywhere. |
| `material.shadeValue` | Shade value | number | `0.66` | 0.2–1 | Brightness of the shade tone relative to the lit tone. |
| `material.shadeHue` | Shade hue shift | number | `16` | -60–60 deg | How far the shade hue moves toward the target hue. |
| `material.shadeTarget` | Shade target hue | number | `245` | 0–360 deg | Hue the shade moves toward (245 = blue-violet). |
| `material.shadeSaturation` | Shade saturation | number | `1.08` | 0.5–1.6 x |  |
| `material.shadeMix` | Shade colour mix | number | `0.12` | 0–1 | Mixes the shade toward the background dark tone. |
| `material.selfShadow` | Self-shadow strength | number | `1` | 0–1 | How fully cast shadows on the object take the shade tone. |
| `material.facetMode` | Facets | select | `"coarse"` | `coarse` \| `mesh` \| `smooth` | Coarse snaps smooth normals to the triangles of a low-poly ball (already faceted meshes keep their faces); Mesh faces uses the triangles. |
| `material.facetAngle` | Facet size | number | `22` | 8–90 deg | Angular width of a coarse facet: 22 gives a 294-facet ball, 30 gives 102 facets, 90 a cube. |
| `material.facetTone` | Facet tone | number | `0.2` | 0–0.5 | Flat brightness step between facets inside each tone, so big planes read; 0 keeps exactly two tones. |
| `material.facet` | Mesh facet blend | number | `1` | 0–1 | Mesh faces mode: 1 = flat triangles; 0 = the mesh normals. |
| `material.shadowMargin` | Self-shadow margin | number | `0.35` | 0–0.8 | Cast shadows only where the surface faces the light by more than this N·L; below it the facets decide. |
| `material.accent` | Accent colour | color | `"#e4572e"` |  | Parts close to this colour get the accent boost. |
| `material.accentBoost` | Accent boost | number | `0` | 0–1 | Saturation and value boost of the accent parts. |
| `material.accentRange` | Accent range | number | `0.25` | 0.02–1 |  |

## gradient

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## poster

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.palette` | Palette | select | `"gig"` | `own` \| `gig` \| `pastel` \| `primary` | Snap every colour to the nearest hue of a palette, or keep the own colours. |
| `material.tones` | Tones | number | `3` | 2–3 | 3 = top, light side, dark side; 2 = light and dark side. |
| `material.topThreshold` | Top threshold | number | `0.6` | 0.2–0.95 | How far up a face must point to take the top tone. |
| `material.sideThreshold` | Side split | number | `0.05` | -0.5–0.6 | N·L where the light side turns to the dark side. |
| `material.shadeHue` | Shadow hue shift | number | `18` | -60–60 deg | Own colours: dark side hue moves toward the target hue. |
| `material.shadeTarget` | Shadow target hue | number | `250` | 0–360 deg |  |
| `material.shadeValue` | Dark side value | number | `0.55` | 0.2–1 | Own colours: brightness of the dark side. |
| `material.shadeSaturation` | Shade saturation | number | `1.12` | 0.8–1.6 x |  |
| `material.topLift` | Top lift | number | `1.22` | 1–1.6 x | Own colours: brightness of the top tone. |
| `material.topWarm` | Top warmth | number | `10` | -30–30 deg | Own colours: top hue moves toward yellow. |
| `material.facet` | Facet | number | `1` | 0–1 | 1 = flat faces; 0 = the mesh normals. |

## riso

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.inkSet` | Ink set | select | `"coral-navy-plum"` | `coral-navy-plum` \| `blue-yellow-red` \| `teal-orange-black` \| `custom` | Built-in sets bring their own paper; Custom uses the ink colours below and the background colour. |
| `material.inkCount` | Inks | number | `3` | 2–4 | Number of drums. A fourth ink takes Ink D (it is dropped in transparent renders). |
| `material.inkA` | Ink A (custom) | color | `"#ff6a5c"` |  |  |
| `material.inkB` | Ink B (custom) | color | `"#1f2a6b"` |  |  |
| `material.inkC` | Ink C (custom) | color | `"#8a2f6e"` |  |  |
| `material.inkD` | Ink D | color | `"#f2c12e"` |  |  |
| `material.opacity` | Ink opacity | number | `0.92` | 0.5–1 | Translucency of each ink: overprints multiply. |
| `material.tints` | 50% tints | boolean | `true` |  | Surfaces may snap to a 50% halftone tint of an ink. |
| `material.overprints` | Overprints | boolean | `true` |  | Surfaces may snap to two inks printed over each other. |
| `material.lightness` | Snap lightness weight | number | `0.7` | 0–2 | How much lightness (vs hue) decides the nearest swatch. |
| `material.paperBias` | Paper avoidance | number | `3` | 1–8 x | Keeps coloured surfaces from snapping to bare paper (1 = plain nearest colour). |
| `material.shadeInk` | Shade ink | select | `"B"` | `A` \| `B` \| `C` \| `D` | Ink of the halftone shade (surfaces already printed in it shade with the next darkest ink). |
| `material.shadeStart` | Shade start | number | `0.3` | 0–1 | Darkness where the first dots appear. |
| `material.shadeEnd` | Shade end | number | `1` | 0–1 | Darkness of the densest shade. |
| `material.shadeDensity` | Shade density | number | `0.8` | 0–1 |  |

## ink

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.ink` | Ink | color | `"#3a2a1e"` |  |  |
| `material.paper` | Surface paper | color | `"#fbf8f1"` |  | Colour of the lit surfaces (the background colour is the sheet around them). |
| `material.threshold` | Shade threshold | number | `0.3` | 0–1 | Light below this (N·L × shadow) prints as solid ink. |
| `material.softness` | Terminator softness | number | `0` | 0–1 | 0 is a one-pixel edge. |
| `material.density` | Ink density | number | `0.95` | 0.5–1 |  |
| `material.toneBand` | Second tone band | number | `0.18` | 0–0.6 | Width (in light) of a lighter tint just above the shade threshold. |
| `material.tone` | Second tone density | number | `0` | 0–0.6 | 0 turns the second tone off; 0.35 is a classic 35% screen. |

## duotone

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## hatch

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.ink` | Hatch ink | color | `"#111111"` |  |  |
| `material.direction` | Stroke direction | select | `"surface"` | `surface` \| `screen` | Surface strokes are slices of the object (they stay on it while orbiting); screen strokes are straight at one angle. |
| `material.angle` | Stroke angle | number | `35` | -90–90 deg |  |
| `material.spacing` | Hatch scale | number | `6` | 3–20 px | Distance between hatch lines in output pixels. |
| `material.weight` | Line weight | number | `1.3` | 0.5–4 px |  |
| `material.variation` | Weight variation | number | `0.2` | 0–0.5 |  |
| `material.start` | Hatch start | number | `0.35` | 0.05–0.8 | Darkness where the first hatch layer begins. |
| `material.cross` | Cross-hatch threshold | number | `0.6` | 0.2–0.95 |  |
| `material.third` | Third layer threshold | number | `0.82` | 0.4–0.99 |  |
| `material.halftone` | Halftone mix | number | `0.2` | 0–0.6 | Dots in the mid-tones, before the hatching starts. |
| `material.dotSize` | Halftone size | number | `5` | 3–12 px |  |
| `material.fillShade` | Shade fill tone | number | `0.8` | 0.3–1 | Brightness of the darker of the two flat fill tones. |
| `material.fillThreshold` | Fill split | number | `0.45` | 0–1 | Darkness where the fill switches to its darker tone. |
| `material.saturation` | Fill saturation | number | `1.3` | 0–2 | Comic fills are flat and saturated: 1 keeps the source colours. |
| `material.paperTint` | Paper show-through | number | `0.25` | 0–1 | How much the paper colour tints the fills. |

## wire

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.ink` | Ink | color | `"#2E3324"` |  | Fill colour. |
| `material.shadeHint` | Shade hint | number | `0` | 0–0.3 | Faint per-face lightening toward the key light (0 = one flat ink). |
| `material.opacity` | Fill opacity | number | `1` | 0–1 | Lets the background show through the fill (lines stay). |
| `material.mode` | Wire | select | `"quad"` | `quad` \| `full` \| `feature` |  |
| `material.width` | Wire width | number | `1` | 0.2–4 px |  |
| `material.minCell` | Minimum cell | number | `6` | 0–24 px | Wire lines fade where triangles are smaller than this on screen (keeps dense meshes legible); 0 never fades. |
| `material.featureWidth` | Feature-edge width | number | `1.5` | 0.2–6 px |  |
| `material.crease` | Feature angle | number | `30` | 1–120 deg | Dihedral angle above which an edge is a feature edge. |
| `material.wireOpacity` | Wire opacity | number | `1` | 0–1 |  |
| `material.linked` | Lines use background colour | boolean | `true` |  |  |
| `material.lineColor` | Line colour | color | `"#E3E021"` |  | Used when the lines are not linked to the background. |

## hologram

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.color` | Glow colour | color | `"#38e1ff"` |  |  |
| `material.opacity` | Body opacity | number | `0.1` | 0–1 | Glow of the faces that look at the camera. |
| `material.rimPower` | Rim sharpness | number | `2.2` | 0.5–6 | Fresnel power: higher keeps the glow on the silhouette. |
| `material.rimIntensity` | Rim intensity | number | `1.6` | 0–4 |  |
| `material.hot` | White-hot edge | number | `0.2` | 0–1 | How far the brightest edge goes toward white. |
| `material.backFace` | Back faces | number | `0.25` | 0–1 | Brightness of the inside (back) faces. |
| `material.intensity` | Brightness | number | `1` | 0–3 x |  |
| `material.detail` | Surface detail | number | `0.6` | 0–1 | How much the source luminance (colours, textures) modulates the glow. |
| `material.tint` | Source tint | number | `0.15` | 0–1 | How much of the source hue tints the glow colour. |
| `material.scanDensity` | Scanlines | number | `90` | 5–300 | Lines over the content height. |
| `material.scanSpeed` | Scanline speed | number | `0.6` | -5–5 lines/s | Lines scrolled per second (negative scrolls down). |
| `material.scanThickness` | Scanline thickness | number | `0.45` | 0.05–0.95 |  |
| `material.scanContrast` | Scanline contrast | number | `0.6` | 0–1 |  |
| `material.sweep` | Sweep band | boolean | `true` |  |  |
| `material.sweepSpeed` | Sweep speed | number | `0.35` | 0–4 /s | Passes over the content per second. |
| `material.sweepWidth` | Sweep width | number | `0.08` | 0.01–0.5 |  |
| `material.sweepStrength` | Sweep strength | number | `1.2` | 0–3 |  |
| `material.flicker` | Flicker | number | `0.15` | 0–1 |  |
| `material.flickerRate` | Flicker rate | number | `14` | 0–60 Hz |  |
| `material.glitch` | Glitch | number | `0.35` | 0–1 | How often slices jump sideways. |
| `material.glitchRate` | Glitch rate | number | `3` | 0–20 Hz |  |
| `material.glitchSlices` | Glitch slices | number | `24` | 2–120 | Slices over the content height. |
| `material.glitchOffset` | Glitch offset | number | `0.05` | 0–0.3 | Largest sideways jump, as a fraction of the content height. |

## nocturne

No material parameters: the style does not change the authored materials, or has nothing to tune there.

## ocean

`look.params` key, then type, default and range.

| Key | Name | Type | Default | Range | Description |
| --- | --- | --- | --- | --- | --- |
| `material.waterColor` | Water colour | color | `"#0f6f8a"` |  |  |
| `material.scatter` | Water brightness | number | `0.42` | 0–3 | Brightness of the light scattered up from inside the water (what a steep view sees). |
| `material.skyTint` | Sky tint | number | `0.45` | 0–1 | How much the sky colour tints the water body. |
| `material.waveShading` | Wave shading | number | `0.35` | 0–1 | Light and dark on the ripple slopes, seen from above. |
| `material.sheen` | Sun sheen | number | `0.12` | 0–2 | Broad sun sparkle around the glint path. |
| `material.waveScale` | Wave scale | number | `1` | 0.1–5 x | Wavelength relative to the content size. |
| `material.waveSpeed` | Wave speed | number | `1` | 0–4 x |  |
| `material.waveHeight` | Wave strength | number | `0.7` | 0–2 | Slope of the ripples (normal strength). |
| `material.distortion` | Reflection distortion | number | `3.7` | 0–20 |  |
| `material.reflection` | Reflection | select | `"mirror"` | `mirror` \| `sky` | Mirror renders the scene a second time from below the water. |
| `material.reflectionResolution` | Reflection resolution | number | `0.5` | 0.25–1 x |  |
| `material.reflectivity` | Reflectivity | number | `0.02` | 0–0.3 | Fresnel reflectance looking straight down. |
| `material.specPower` | Glint sharpness | number | `140` | 10–600 |  |
| `material.specIntensity` | Glint strength | number | `2.2` | 0–6 |  |
| `material.waterline` | Waterline | number | `0.12` | 0–0.6 | Water height above the content bottom, as a fraction of its height. |
| `material.bob` | Bob | boolean | `true` |  | The sea rises and falls gently around the content. |
| `material.bobAmount` | Bob amount | number | `0.025` | 0–0.2 | Fraction of the content height. |
| `material.bobPeriod` | Bob period | number | `4` | 0.5–20 s |  |
| `material.extent` | Sea size | number | `40` | 5–200 x | Water plane size in content sizes. |
