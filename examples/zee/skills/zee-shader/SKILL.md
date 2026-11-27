---
name: zee-shader
description: Material layer of a Zee Tool object - built-in shader presets (pbr, toon, pixel, matcap, clay, glass), custom TSL modules (*.tsl.js), node-graph materials and how an explicit material combines with look.style. Use for a custom surface or pattern, or when a material fails; to pick a whole look (felt, clay, toon, ...) use zee-style.
---

# zee-shader

Materials live in the `materials` array of an `*.object.json` file. Use a preset for common looks, or a small `*.tsl.js` module when no preset fits.

**Picking a look is `zee-style`.** A style (`look.style`) is the material, lights, ground shadow, background and post together, with its own `look.params` and recommended geometry. Use `zee-style` to choose it, adapt meshes and tune it. Use this skill for the material layer: an explicit material of your own, a procedural pattern, a node graph, or a material that fails. The styles and the `material.*` parameters each exposes are listed in `references/styles.md` (generated from the engine).

## When to use

- The user asks for one specific surface that no style gives: a metal, a striped pattern, glass, a gradient, noise.
- A material looks wrong and its params or module need fixing.
- You need to know whether a material or the style decides how a mesh looks (next section).

## Material and style: which wins

`materials` and `look.style` act on different things and combine this way:

- `"materials": []` (empty): the mesh shows its own materials (a GLB's, or the default grey PBR). A style then restyles them: it reads each material's colour, texture map and vertex colours and draws them its way. This is the normal case with a style.
- `"materials": [ one entry ]`: the explicit material wins. `materials[0]` covers the whole object and the style does not replace it; the style still supplies the lights, ground, background and post. Use this for a deliberate custom surface inside a styled scene.
- Style `source`: nothing is restyled. Authored materials (empty list, preset or module) show as written, under the scene's own lights and post. It is also what the Stage shows while a style has no runtime yet (a warning says so).
- Style parameters (`look.params`, keys like `material.length`) tune the style's own material only. They do nothing for an explicit `materials[0]`, whose params are in the material entry.
- Removing `look.style` restores the authored materials exactly.

When the result is not what you expected, check in this order: `materials` (explicit wins), then `look.style`, then `look.params`.

## Workflow

1. Decide whether a style already gives the look (`zee-style`). If it does, set `look.style` and keep `materials: []`.
2. Otherwise pick a preset. Presets and every param (defaults, ranges): `references/presets.md`.
   - `pbr`: metal/rough physical material with optional emissive glow.
   - `toon`: cel-shaded bands, a rim light and an outline.
   - `pixel`: faceted, posterized, optionally dithered look.
   - `matcap`: lighting baked into a texture; ignores scene lights.
   - `clay`: matte, non-metal, soft rim.
   - `glass`: transmissive glass with refraction.
3. If no preset fits, write `zee/shaders/<name>.tsl.js` following `references/module-contract.md`.
4. Edit `materials` in the object file: `{ "id", "preset", "params" }` or `{ "id", "module", "params" }`. Use `"materials": []` for the mesh's own materials.
5. Run `npx zee-tool validate` and fix every problem it prints.
6. Look at the object in the app tab (`npx zee-tool dev`; module edits hot-reload), or render it: `npx zee-tool render <id> --preset hd` (see the `zee-render` skill).

## Rules

- Shaders are TSL (three.js Shading Language) node materials only.
- Never write `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile`, raw GLSL or raw WGSL, in a module or anywhere else. They do not work on the WebGPU renderer and cannot be saved in the file. Build the effect from TSL nodes.
- Modules have no `import` statements: they receive `{ tsl, uniforms }` in the default export.
- The module path must end in `.tsl.js` and is relative to the object file (`../shaders/stripes.tsl.js`).
- Colors are `#rrggbb` strings. Booleans are `true`/`false`. Numbers are clamped to the range in `references/presets.md`.
- Textures are a path relative to the object file or a built-in ref: `builtin:matcaps/clay.png`, `builtin:matcaps/studio.png`, `builtin:matcaps/chrome.png`.
- Only `materials[0]` is applied, and it covers the whole object. Extra entries are ignored.
- Material ids are kebab-case and unique within the object.
- Do not edit `references/presets.md` or `references/styles.md`: they are generated.

## Example: preset material

```json
"materials": [
  { "id": "toon", "preset": "toon", "params": { "bands": 4, "outlineWidth": 0.02 } }
]
```

A toon material is a `preset: "toon"` entry in `materials`. Params you leave out use the defaults.

## Example: module material

`zee/objects/stripes-sphere.object.json`:

```json
"materials": [
  { "id": "stripes", "module": "../shaders/stripes.tsl.js", "params": { "count": 12 } }
]
```

`zee/shaders/stripes.tsl.js`:

```js
export const base = 'standard'
export const params = [
  { key: 'colorA', label: 'Color A', type: 'color', default: '#ff5a36' },
  { key: 'colorB', label: 'Color B', type: 'color', default: '#1d3557' },
  { key: 'count', label: 'Count', type: 'number', default: 8, min: 1, max: 64, integer: true },
]
export default function create({ tsl, uniforms }) {
  const { mix, step, fract, uv } = tsl
  return { colorNode: mix(uniforms.colorA, uniforms.colorB, step(0.5, fract(uv().x.mul(uniforms.count)))) }
}
```

## Troubleshooting

Warnings (the material still applies):

- `only the first material is applied in this version`: `materials` has more than one entry. Keep one.
- `<key>: <value> is outside <min>–<max>, clamped to <clamped>`: set the value inside the range.
- `<key>: "<value>" is not a #rrggbb color, using default`: write colors as `#rrggbb`.
- `<key>: expected number, using default` (also `expected color`, `expected boolean`, `expected texture`): the value has the wrong type.
- `<key>: unknown parameter, ignored`: the key is not a param of that preset or module. Check `references/presets.md`.
- `<key>: could not load "<ref>" (<reason>)`: the texture path is wrong. Use a path relative to the object file or a `builtin:` ref.

Errors (the object shows the default grey `pbr` material):

- `Shader module failed: <message>`: the module is broken. The messages and their fixes are in `references/module-contract.md`, for example `default export must be a function`, `returned key "<key>" is not one of colorNode, normalNode, roughnessNode, metalnessNode, emissiveNode, opacityNode, positionNode`, `<key>: expected a TSL node`, `params.<index>.<field>: <problem>`.
- `Material failed: <message>`: a preset or the base material could not be built. Check the params against `references/presets.md`.
- `materials.0: Invalid input` or `materials.0.module: must end with .tsl.js` from `validate`: use one of the six preset names (and only `id`, `preset`, `params`), or a path ending in `.tsl.js`.

## Style fit

A style looks right only on suited geometry and camera. `zee-style` teaches building or adapting meshes and scenes for each style and the `zee-tool style` command that applies a style with its recommended camera and adapt ops.
