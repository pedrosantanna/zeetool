# Zee Tool Phase 7 — Styles (material + light composition + post)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Every style task ends with a rendered contact sheet compared side by side with its reference; "a preset exists" is not done.

**Why:** maintainer feedback (2026-11-24): the shaders chosen so far look poor. What the maintainer calls a "shader" is a **style**: the material, the light composition, the post-processing and the background together. They named the targets: their own Snuffle illustration viewer (where the light and shade change colour with the background), three.js `webgl_postprocessing_pixel` and `webgl_shaders_ocean`, threejsdemos toon / subsurface / hologram, and eleven image references (felt wool character, pastel soft clay, vinyl toy with subsurface glow, isometric line art, grainy gradient poster, low-poly pixel texture, PC-98 dithered anime, flat low-poly characters with hard two-tone shadows, risograph print with halftone, two-colour technical ink print, engraved comic with hatching). They also asked that the toolkit's harness (skills, kit, CLI) teach agents how to build objects, or adapt existing meshes and scenes, so they fit each style.

**Goal:** one click on a style card gives a professional result on any object or scene, and the style is a starting point, not a locked preset: each style exposes **every adjustable parameter its shader, its lights, its ground/background and its post passes have**, so the user can tune all of it. Everything renders identically in the viewport, `zee-tool render`, video and GIF.

**Parameters (maintainer, 2026-11-24: "the point is not only to learn the presets, but that each preset brings all the adjustable parameters the shader and the lights allow").** A style's `params` is the complete list, each `ParamDef` carrying `group` (`material` | `light:<lightId>` | `shadow` | `background` | `outline` | `post:<passId>`), `primary?: true` for the handful shown first, units, range, step and default. Every light of the rig is editable (on/off, colour, intensity, azimuth, elevation, softness/size, shadow on/off), every post pass is editable (on/off plus its own parameters), background and ground too. Values live in `look.params` keyed `<group>.<key>`; only values that differ from the style's defaults are written to the file. "Reset" per parameter, per group and for the whole style.

**Architecture:** a style is a bundle resolved by the Stage: `material` (how every mesh is shaded, keeping its own base colour or texture), `lights` (rig with directions, colours, intensities), `ground` (flat / soft / contact shadow, or none), `background` (solid, gradient, sky), `post` (ordered node passes) and optional `extras` (shells for fur, a water plane). The catalog (ids, labels, descriptions, parameter definitions, defaults) is Node-safe data in the engine root so the schema, the CLI and the UI share it; the runtime of each style lives under the `stage` entry in its own file. `look.style` selects it and `look.params` holds its parameter values; the existing `look` fields (background, light azimuth/elevation/followCamera, outline, shadow) stay as overrides on top of the style's defaults.

**Tech:** three r187 TSL only (no `ShaderMaterial`, no GLSL passes). Building blocks shipped with three: `PixelationPassNode`, `RetroPassNode`, `GTAONode`, `BloomNode`, `DepthOfFieldNode`, `FilmNode`, `DotScreenNode`, `SobelOperatorNode`, `MeshSSSNodeMaterial`, `MeshToonNodeMaterial`, `WaterMesh`, `SkyMesh`. Technique notes per reference: `docs/superpowers/research/2026-11-24-styles.md` (from the research task).

**Spec:** design doc sections on shaders and lighting; this plan extends them.

## Global Constraints

- All earlier constraints (TSL node materials only; engine root Node-safe; deterministic exports through `Stage.setTime`; schema changes additive to object v3 / scene v1 with tolerant parsing; `pnpm docs:schema` after schema changes; skills mirrored to `examples/zee/skills/`).
- Third-party demo code (threejsdemos.com) is a visual reference only: re-implement the look, do not copy code. three.js examples are MIT and may be adapted with a row in `docs/REFERENCES.md`.
- No textures downloaded: every noise, fibre, grain or dither pattern is procedural (TSL) or generated at build time by a repo script under a CC0 note.
- Every animated style (hologram, ocean, felt flyaways, film grain) is a pure function of the stage time.
- A style must look right on: a code-modeled illustration prop, the procedural character, a GLB with its own textures, and a scene with several instances; and on both backends (WebGPU, WebGL2 fallback) or it declares the fallback it uses.
- Performance budget in the viewport at 1440×900 on the WebGL2 fallback: ≥ 30 fps for the three-object test scene; heavier settings (shell count, AO samples) scale with the existing quality chip.
- Objects without `look` render exactly as before.

## Review Focus

1. A style applied to a mesh with a texture map must keep the texture (tinted by the style), not drop to a flat colour. → 7.1 material adapter test + contact sheet with the textured GLB.
2. A skinned, animated character must keep working in every style (shells and outlines follow the pose; flat shadows use the animated pose). → 7.1 e2e with the walk loop; each style sheet includes the character.
3. Switching styles repeatedly must not leak GPU resources or leave lights/post passes of the previous style behind. → 7.1 unit test on runtime dispose + e2e switching through every style.
4. Transparent output (PNG/WebM alpha) must stay correct with post passes that composite a background (gradient, grain, pixelation). → 7.1 render test per style with `transparent: true`.
5. Low-resolution styles (pixel, retro, dither) must produce the same pixel grid in the viewport and in a 4× supersampled render. → 7.3 test on pixel-grid size versus output size.

## Style catalog

| id | Reference | Material | Lights | Ground / background | Post |
|---|---|---|---|---|---|
| `source` | — | as authored | scene lighting | as authored | scene post |
| `illustration` | Snuffle viewer (parity) | two-tone: lit = base; shade = mix(base × 0.56 × ambient tint, background dark, 0.36); ambient tint = mix(white, background hue, 0.5) | one key, az −30° el 62° | flat cast shadow in the background's dark tone (pull 0.5); background swatches each with its own dark tone | id/normal/depth ink outline 1.25 px, crease 35° |
| `lineart` | image 4 (top) | flat white (or one fill colour) | same key | pale flat shadow tinted by the ink | single-colour ink outline (default blue `#2B50D8`), slightly thicker silhouette |
| `grain` | image 5 | smooth two-tone gradient terminator, noise-dithered; saturated poster palette | hard key from the side, soft fill | long hard shadow; solid or radial gradient background | film grain weighted to the shade |
| `toon` | threejsdemos toon | banded diffuse (2–5 steps), hard specular, rim | key + rim | soft contact shadow; solid background | optional ink outline |
| `pixel` | three `postprocessing_pixel` | PBR, flat normals optional | key + ambient | soft shadow | pixelation pass with normal and depth edge highlights |
| `retro` | image 6 | faceted flat shading, posterized colour, texel-snapped noise | flat key + ambient | none; mid-grey background | low-res nearest upscale, vertex jitter (RetroPass), light grain |
| `dither` | image 7 | hard cel bands with white highlight shape | key | flat shadow | fixed small palette + ordered Bayer/checker dither in low-res pixel space, 1 low-res px outline |
| `subsurface` | threejsdemos subsurface | SSS (thickness from inverted-normal AO or wrap + back-light transmission) | key + strong back light | soft shadow; dark gradient | bloom (subtle) |
| `vinyl` | image 3 | smooth SSS plastic, soft specular, fabric micro-weave option | large soft key, coloured bounce, rim | soft contact shadow; saturated vertical gradient | AO, mild bloom, slight DOF |
| `clay` | image 2 | matte pastel, soft wrap diffuse, fingerprint-scale roughness noise | large softbox top-left, sky fill | soft shadow; flat light-grey background | GTAO, fine grain |
| `felt` | image 1 | wool: shell-textured fibres (count by quality), fuzz rim/sheen, albedo fibre noise, flyaway silhouette | warm soft key, cool fill, rim | soft shadow; warm gradient background | AO, DOF, fine grain |
| `lowpoly` | image 8 | faceted flat colour, two tones split by a hard light terminator and hard self-shadow, no gradients | one hard key, no fill | no ground shadow or a hard one; light-grey background | none (crisp edges, MSAA) |
| `riso` | image 9 | 2–4 spot inks: each surface snaps to an ink, shade rendered as stipple grain and halftone dots of the darker ink | hard key | paper-coloured border and background ink | halftone screen, grain, slight ink misregistration, paper texture |
| `ink` | image 10 | white paper fill; shade and cast shadow as solid ink | hard key from above-left | solid ink cast shadow; paper background | thin ink outline, 1–2 px colour misregistration, paper grain |
| `hatch` | image 11 | flat colour fills; shade drawn as engraving hatch lines (cross-hatch in the darkest band) following screen or surface direction | key | hatched contact shadow; cream paper background | bold ink outline, halftone option, paper grain |
| `poster` | image 13 | hard-edge painting: unlit flat colour per face group — each surface takes one of three tones (top / light side / dark side) of its own hue chosen by face orientation to the key, no gradients, no outline; bold palette | one key used only to pick tones | none or flat shadow in a darker flat tone; black or cream background | canvas weave + faint brush texture, slight edge wobble |
| `wire` | image 12 | solid dark fill with the mesh's edges drawn as thin lines in the background colour (feature edges by crease angle, optional full triangle/quad wireframe, hidden-line removal on) | none (unlit duotone) | none; one flat saturated background (default `#E3E021` with ink `#2E3324`) | none; pairs with the exploded view of 7.10 |
| `hologram` | threejsdemos hologram | fresnel glow, scanlines, flicker, glitch offset, additive, double-sided | none (emissive) | none; dark background | bloom, optional chromatic shift |
| `ocean` | three `shaders_ocean` | object as authored | sun | animated water plane with sun glint and reflection; sky background | none |

`plush` (added in 6.8) becomes an alias of `felt` when parsing.

## Waves

| Wave | Tasks |
|---|---|
| A | 7.0 research (running) · 7.1 style foundation |
| B (parallel, one file set per style) | 7.2 illustration parity + lineart + grain · 7.3 pixel + retro + dither · 7.4 toon + hologram + ocean · 7.5 subsurface + vinyl + clay · 7.6 felt · 7.9 lowpoly + riso + ink + hatch |
| C | 7.7 Visual tab: style cards with rendered thumbnails, parameters, light composition · 7.10 style fit: building and adapting meshes and scenes per style · 7.8 skills, examples, docs, e2e, README media |

### Task 7.1: Style foundation
Files: `engine/src/styles/catalog.ts` + `styles/catalog/<id>.ts` (Node-safe: `StyleId`, `STYLE_IDS`, `StyleDef { id, label, description, params: ParamDef[], defaults: { background, light, shadow, outline } }`), `engine/src/styles/runtime/types.ts` (browser: `StyleRuntime { materialFor(source: StyleSource): NodeMaterial | null; lights: Object3D[]; ground?: Object3D; backgroundNode?: Node; post?(input: PostInput): Node; extras?: Object3D[]; update(params, look): void; setTime(t: number): void; setQuality(q): void; dispose(): void }`, `StyleSource { color, map, skinned, mesh }`, `registerStyle(id, factory)`), `styles/runtime/registry.ts`, `stage/styleBinding.ts` (applies a runtime to object and scene graphs: per-mesh material swap with restore, light rig swap, ground, background, post chain, extras; dispose on switch), `schema/look.ts` (`style` accepts every `STYLE_IDS` value, `plush` → `felt`; `params?: Record<string, ParamValue>`), `post/pipeline.ts` (style post stage between scene pass and existing effects; gradient/solid background compositing that respects transparent renders; shared id/normal/depth MRT available to styles), shared helpers `styles/runtime/shared/{background,groundShadow,softLight,noise,outline}.ts`, Stage wiring (`setLook`, time, quality, render paths). Port `illustration` and `source` to runtimes with unchanged output. Harness: `scripts/style-sheet.mjs` (+ `pnpm styles:sheet [--style id]`) drives the headless RenderView to render a fixed test set per style — sphere + rounded box + torus knot scene, the procedural character in walk pose, one illustration prop (delivery box), one textured GLB fixture (generated checker texture) — into `docs/media/styles/<id>.png` contact sheets (2×2, 1600×1600). Tests: catalog/schema round-trip and alias; binding restores source materials; dispose leaves no lights/passes; texture kept; transparent render alpha; e2e switching through every registered style on the character with the walk loop.

### Task 7.2: Illustration parity, line art, grain
`styles/catalog/{illustration,lineart,grain}.ts`, `styles/runtime/{illustration,lineart,grain}.ts`. Illustration: verify numerically against the reference formulas (shade, ambient tint, shadow, per-background dark tone table with every swatch of the reference) and visually against the reference viewer screenshots; the light and shade must change colour when the background changes. Line art and grain per the catalog. Tests: tone math for each background swatch; grain is deterministic per frame index; sheets.

### Task 7.3: Pixel, retro, dither
`styles/catalog/{pixel,retro,dither}.ts`, runtimes. Pixel: `pixelationPass` with pixel size, normal edge and depth edge strengths matching the three example defaults. Retro: low-res nearest, posterize, vertex snap, faceted normals. Dither: cel bands + palette LUT (built-in 16-colour palettes, selectable) + ordered dither in low-res space. Tests: Review Focus 5; palette quantization picks nearest; sheets.

### Task 7.4: Toon, hologram, ocean
Runtimes per the catalog. Ocean adds a water plane sized to the scene bounds × 40 with deterministic waves and a sky; objects sit at the waterline with an optional bob. Tests: hologram and ocean are pure functions of time; sheets (ocean sheet at t = 0 and t = 1.5 s).

### Task 7.5: Subsurface, vinyl, clay
Runtimes per the catalog; soft key lights use large-radius shadow sampling; AO from `GTAONode` scaled by quality. Tests: light rigs from catalog defaults; sheets.

### Task 7.6: Felt
Shell texturing with instanced shells following skinning and deformers, fibre density/length/flyaway parameters, fuzz rim, wool albedo noise; shell count 12/24/48 by quality. Tests: shell meshes follow the animated pose (bounding sphere per frame); sheets including a close-up.

### Task 7.7: Visual tab
Style cards (thumbnail rendered per style from the object's own geometry, cached; name + one-line description); below, the selected style's primary parameters, then one collapsible group per parameter group generated from the catalog — Material, one group per light (toggle, colour, intensity, direction pad for azimuth/elevation, softness, shadow), Shadow, Background (swatches + custom), Outline, one group per post pass (toggle + parameters) — each with reset; follow-camera for lights; per-object materials move under Advanced. Remove the weak legacy presets from the first level. Tests: selecting a style writes `look.style`; parameters write `look.params`; legacy files open.

### Task 7.8: Skills, docs, examples, acceptance
`skills/zee-shader` rewritten around styles (catalog table generated from the engine), `zee-render` flags, examples: every illustration prop on `illustration`; `hero-stylized` on `felt`; `runner-videogame` untouched (maintainer edits); README media from the sheets; `phase-7-acceptance.spec.ts` (each style renders, differs from `source`, and survives a video export).

### Task 7.9: Low-poly, poster, wire (7.9a) and riso, ink, hatch (7.9b)
`styles/catalog/{lowpoly,poster,wire,riso,ink,hatch}.ts`, runtimes per the catalog. Low-poly computes faceted normals in the shader (screen-space derivatives) so smooth meshes also facet, and uses hard shadow maps for self-shadow. Riso snaps colours to the selected ink set (built-in sets: coral/navy/plum, blue/yellow/red, teal/orange/black) and renders shade as stipple + halftone. Ink is paper + one ink (default dark brown `#3A2A1E`) with solid shade and shadow. Hatch draws shade as line hatching whose density follows the light, with a cross-hatch band. Poster quantizes each face's lighting to three flat tones per hue (top, light side, dark side) with a procedural canvas texture. Wire draws feature edges (crease angle) or the full wireframe with hidden lines removed, in the background colour over a solid ink fill, constant width in px. Tests: ink snapping picks the nearest ink; hatch and stipple are stable per frame (no shimmer between frames at a fixed camera); sheets.

### Task 7.10: Style fit — building and adapting meshes and scenes
Goal: an agent asked for "a felt fox" or "make this GLB fit the low-poly style" knows what to model and what to change. Files: catalog `fit` block per style (Node-safe data: `geometry` hints — roundness/bevel radius, segment counts, minimum feature size relative to object height, facet vs smooth normals, part separation for outline ids; `palette` — recommended colour count and built-in palettes; `scene` — camera (projection, elevation, azimuth, focal length), framing margin, ground, background; `avoid` list), generated into `skills/zee-style/references/styles.md` by `pnpm docs:schema`; new skill `skills/zee-style/SKILL.md` (choose a style → build or adapt → apply → verify with `zee-tool render` and compare with the style sheet) with one recipe per style, and cross-links from `zee-mesh`, `zee-character`, `zee-scene`, `zee-shader`; kit additions for code-modeled objects (`roundedBox`, `bevel` option, `seg` presets `lowpoly | smooth`, per-style palettes via `kit.palette(style)`); mesh adaptation ops, additive to `MeshOp` and usable on any mesh source through a new optional object field `adapt: AdaptOp[]` evaluated after loading (`facet` — unweld to flat normals; `simplify` — target ratio or triangle count through meshoptimizer; `smooth` — recompute smooth normals with a crease angle; `round` — bevel-like normal rounding; `inflate` — push along normals for chunkier toys; `snapColors` — quantize vertex/material colours to a palette); an exploded view for multi-part objects and scenes (`look.explode: { amount, axis }`, parts spread along the axis in stacking order, animatable, deterministic) as in the wireframe reference; CLI `zee-tool style <object|scene> --style <id> [--adapt] [--dry-run]` that writes `look` (style defaults, recommended camera for scenes) and, with `--adapt`, the recommended `adapt` ops, printing what it changed. Tests: each adapt op on fixtures (triangle counts, normals, colour sets), CLI dry-run output, skill docs up to date, schema round-trip and migration-free load of files without `adapt`.
