---
name: zee-style
description: Make objects and scenes fit a visual style (felt, clay, low-poly, toon, pixel, riso, ink, hatch, wire and the rest of the style catalog) - choose the style, build new geometry for it or adapt an existing mesh or scene, apply it with `zee-tool style`, then verify with a render. Use when asked for "a felt fox", "make this GLB low-poly", "fit this scene to the riso look" or an exploded view.
---

# zee-style

A style is the material, light rig, ground, background and post together (`look.style`; `zee-shader` explains how it combines with explicit materials). A style looks right only when the geometry, palette and camera suit it: a smooth 50k-triangle mesh in `lowpoly` is noise, a razor-edged box in `clay` shows dark lines. This skill says what to model, what to change in a mesh you already have, and how to check the result.

## Workflow

1. **Choose.** Pick a style id from `references/styles.md` (the first table lists segments, normals, bevel, colours and camera per style). Ask when the user's words fit several.
2. **Build or adapt.**
   - New object: write a code-modeled object (`zee-mesh`) with the numbers of the style's recipe below, using the kit: `kit.roundedBox`, the `bevel` option, `seg: 'lowpoly' | 'smooth'` and `kit.palette('<style>')`.
   - Existing GLB, primitive or procedural mesh: add `adapt` ops to its object file (see "Adapting an existing mesh").
   - Existing scene: see "Adapting a scene".
3. **Apply.** `npx zee-tool style <id|path> --style <style> [--adapt] [--dry-run]`. It writes `look.style`, drops `look.params` of the old style, and for a scene sets the recommended camera. With `--adapt` it also writes the style's recommended `adapt` ops into an object. It prints every change; `--dry-run` writes nothing. Unknown styles and targets exit 2.
4. **Verify.** `npx zee-tool render <id> --preset hd` and compare with the style sheet in `docs/media/styles/` of the Zee Tool repository (same subject lit the same way). Check silhouette first, then shade, then colour count. Adjust the model or the `adapt` ops and render again; tune the style's own parameters through `look.params` (see `zee-shader`) only after the geometry fits.

`zee-tool validate` checks that the files still parse. Units below: "H" is the object height.

## Adapting an existing mesh

`adapt` is an optional list on `*.object.json`, applied in order after the mesh loads (any source: GLB, primitive, procedural, model, character) and before materials. Files without it load unchanged.

| Op | Effect | Typical use |
| --- | --- | --- |
| `{"op":"facet"}` | flat per-face normals (unwelds) | lowpoly, retro, pixel, poster |
| `{"op":"simplify","ratio":0.3}` or `{"triangles":1000}` | fewer triangles (meshoptimizer; a vertex-clustering fallback warns when its WASM is missing) | any budgeted style; run before `facet` |
| `{"op":"smooth","creaseAngle":35}` | smooth normals, edges sharper than the angle stay hard | toon, illustration, ink |
| `{"op":"round","amount":0.5}` | bevel-like normal rounding, silhouette unchanged | clay, vinyl, felt |
| `{"op":"inflate","amount":0.01}` | pushes vertices along smooth normals by a fraction of the largest size | chunkier toys (clay, vinyl, felt) |
| `{"op":"snapColors","palette":"pixel-16"}` | snaps vertex, material and kit colours to a named or listed palette | pixel, retro, dither, riso, poster |

Rules: ops on skinned meshes keep skin attributes; `inflate` and morph-target `simplify` are skipped with a warning (`zee-tool render` prints warnings). Texture maps are not changed by `snapColors`. Ground surfaces of code-modeled objects are left alone. Order matters: `simplify` -> `facet` or `smooth` -> `round` -> `inflate` -> `snapColors`.

Walkthrough, "make this GLB fit lowpoly":

1. `npx zee-tool style statue --style lowpoly --dry-run --adapt` shows the changes.
2. Run it without `--dry-run`: `look.style` is `lowpoly` and `adapt` holds `simplify` to 1000 triangles, then `facet`.
3. `npx zee-tool render statue --preset hd`. If it is still too detailed lower `triangles` to 600; if features vanished raise it or build the missing part by hand. If colours are many, add a `snapColors` op with `lowpoly-6`.

## Adapting a scene

1. `npx zee-tool style <scene> --style <id>` sets `look.style` and the style's camera (projection, field of view from the focal length, direction by elevation and azimuth; the target and the distance are kept). Check the framing and move `camera.position` along the view direction if the subject is cut.
2. Every instanced object should fit the style: run `zee-tool style <object> --style <id> --adapt` for each object file (the command lists them), or leave objects that already fit.
3. Use the scene `margin` of the style (free space around the subject), the style's ground and background (see the Scene lines of `references/styles.md`), and keep the lights to the style's rig: remove scene post effects the style replaces (grain, pixelate, bloom).
4. Render a still at several `--time` values if instances move.

## Exploded view

`look.explode: { "amount": 0.8, "axis": "y" }` on an object or scene spreads the parts along the axis in sorted order about the content centre: parts are the direct children (or `userData.part` groups, kit option `part`) of a code-modeled object, the instances of a scene. `amount` 0 is assembled, 1 about doubles the spread, up to 4. It is deterministic, works with entry and idle motion and is included in renders and videos (animate it by rendering several amounts). Build parts as separate meshes stacked in assembly order. Best with `wire`; works with every style.

## Recipes (one per style)

Numbers are starting points; `references/styles.md` has the generated, complete data.

- **source**: nothing to adapt; the authored materials and lights stay.
- **illustration**: chunky bevelled solids, 48-64 segments, bevel 1-1.5% H, one `part` name per sub-object, 6-10 colours from `kit.palette('illustration')`; isometric (35.264, 45), render at 2x.
- **lineart**: CAD-like solids, chamfer 1-2% H, separate sub-objects, cylinders 32 segments; white body plus 6-8 spot colours; isometric orthographic, no ground; 8% margin.
- **grain**: long simplified volumes, tubes of 16 segments, smooth normals, features at least 3% H, 3-10k triangles; 5-6 colours; low camera, fov 45-60, large flat back shape.
- **toon**: convex volumes, closed smooth normals (crease 45), 2-5k triangles, separate face/hair/clothes; 3-6 colours; fov 35-50, slightly low angle.
- **pixel**: chunky primitives, bevel 1-2 segments, features at least 1.5x the pixel size, 8-16 colours (`pixel-16`); orthographic isometric, subject about 60% of the frame.
- **retro**: 300-1500 triangles, limbs 6-8 sided, head 12-16 sided, split polygons wider than 25% of the screen, vertex colours; wide fov 60-75, grey background.
- **dither**: anime-proportioned low-poly (3-6k), hair as 6-10 clumps, flat eye meshes, smooth skin and cloth; 16 shared colours (`pc98-16`); long lens, frontal three-quarter, pixel-grid camera.
- **subsurface**: closed, rounded, thick forms (thickness at least 5% H), 5-20k triangles, smooth normals, no interior coplanar faces; dark background, light behind.
- **vinyl**: oversized head (1:2.5-3), separate dot eyes, ears and nose 3-5% of the head thick, clothes with 1-2% shell thickness, 20-50k triangles; 3-4 colours on coral; fov 15-25 portrait.
- **clay**: bevel 3-6% of the part, 3-4 segments, features at least 2% of the composition, tubes 24-48 segments, 1-2% gaps between parts, 4-6 pastels; fov 25-35, centred, grey-lilac background.
- **felt**: lumpy forms (displace 2-5% of the head), hair as 8-12 segment ropes, uniform UV density, creases 1-2%, glossy smooth eyes; muted saturated colours; fov 20-30, tight portrait.
- **lowpoly**: 300-1500 triangles, 6-8 sided limbs, 8-12 sided head, strictly faceted, parts separated, features at least 4% H, no pure white; fov 25-35, three-quarter above eye level, grey ground.
- **poster**: chunky hard-surface, single chamfer, 12-20 sided rounds, features at least 2%, one hue per object, 5 hues x 3 tones; tight crop, black or cream.
- **riso**: simple rounded shapes, 1-3k triangles, split objects by ink; 3-4 inks (`riso-*` palettes); orthographic or long lens, paper background.
- **ink**: hard-surface with bevel 0.5-1.5% of the part, cylinders 24-32, panels as separate bodies; two colours (`ink-brown`); isometric or cabinet oblique.
- **hatch**: clean exaggerated forms, 2-8k triangles, consistent UVs (hatching follows them), separate cloth/skin/hair; 4-6 flat colours; fov 30-40, dramatic angle.
- **wire**: closed quad meshes of 6-24 segments per face, bevel 2 segments, uniform wire density, parts stacked in assembly order for `look.explode`; two colours; axonometric.
- **hologram**: closed surface-rich shape, 20-100k triangles, smooth normals, at least 100 vertical rings for glitch slices; one hue; dark background.
- **ocean**: floating objects with the waterline slightly overlapping the surface; low camera (3-15 degrees), horizon at the upper third.

## Common mistakes

- Judging by the viewport alone: render with `zee-tool render` (the style may differ on the WebGL2 fallback).
- Smooth `adapt` on a style that expects facets, or `facet` before `simplify` (decimating faceted meshes degrades borders).
- Many colours in a palette-limited style: use `snapColors` or `kit.palette('<style>')`.
- Editing `look.params` of one style after switching to another: they do not carry over.

See also: `zee-shader` (materials, TSL modules and how they combine with a style; `look.params` keys per style in its `references/styles.md`), `zee-mesh` (kit), `zee-character` (characters in a style), `zee-scene` (cameras and instances), `zee-render` (verification).
