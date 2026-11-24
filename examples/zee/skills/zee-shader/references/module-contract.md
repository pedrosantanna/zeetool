# Shader module contract

A custom shader is an ES module named `*.tsl.js`, stored in `zee/shaders/` and referenced from an object file:

```json
{ "id": "stripes", "module": "../shaders/stripes.tsl.js", "params": { "count": 12 } }
```

The path is relative to the object file. The file name must end in `.tsl.js`. Editing the file hot-reloads the object in the app.

## Exports

| Export | Required | Meaning |
| --- | --- | --- |
| `default` | yes | A function `({ tsl, uniforms }) => nodes`. Called once per load. |
| `params` | no | Array of parameter definitions (default `[]`). |
| `base` | no | Material class: `'standard'` (default), `'physical'`, `'toon'` or `'basic'`. |

The module must contain no `import` statements. Everything it needs arrives through the factory argument.

## Parameter definitions

Each entry of `params`:

| Field | Required | Meaning |
| --- | --- | --- |
| `key` | yes | Non-empty string. The name used in `uniforms` and in the object file's `params`. |
| `label` | yes | Non-empty string shown in the app. |
| `type` | yes | `number`, `color`, `boolean` or `texture`. |
| `default` | yes | A number, a boolean, a `#rrggbb` color string, or a texture string (path or `builtin:` ref), matching `type`. |
| `min`, `max`, `step` | no | Numbers. `min` and `max` clamp `number` values. |
| `integer` | no | Boolean. Rounds `number` values. |
| `description` | no | String. |

Values from the object file are checked like the presets: out-of-range numbers are clamped, wrong types fall back to the default, unknown keys are ignored, each with a warning.

## Factory argument

- `tsl`: the full `three/tsl` namespace (three 0.187).
- `uniforms`: one entry per param, by `key`. `number` params are float uniform nodes, `color` params are color uniform nodes, and `boolean` params are float uniforms holding 0 or 1. `texture` params are texture nodes (sampled with the mesh uv by default; use `uniforms.map.sample(someUv)` for other coordinates). Uniforms update live when params change in the app; the module is not reloaded. A texture that fails to load is replaced by a white texture and reports a warning.

## Returned nodes

Return a plain object. Allowed keys, each a TSL node:

`colorNode`, `normalNode`, `roughnessNode`, `metalnessNode`, `emissiveNode`, `opacityNode`, `positionNode`

Returning `opacityNode` makes the material transparent. Any other key is an error. Build nodes with `tsl` functions; never create a `ShaderMaterial` or write raw GLSL or WGSL.

## Annotated module

```js
// zee/shaders/stripes.tsl.js — no import statements
export const base = 'standard' // standard | physical | toon | basic
export const params = [
  { key: 'colorA', label: 'Color A', type: 'color', default: '#ff5a36' },
  { key: 'colorB', label: 'Color B', type: 'color', default: '#1d3557' },
  { key: 'count', label: 'Count', type: 'number', default: 8, min: 1, max: 64, integer: true },
]
export default function create({ tsl, uniforms }) {
  const { mix, step, fract, uv } = tsl // take what you need from tsl
  // stripe = 0 or 1, flipping `count` times across the u coordinate
  const stripe = step(0.5, fract(uv().x.mul(uniforms.count)))
  return { colorNode: mix(uniforms.colorA, uniforms.colorB, stripe) }
}
```

## Names from `tsl` that modules commonly use

All of these exist in `three/tsl` 0.187:

- Construction: `Fn`, `uniform`, `float`, `vec2`, `vec3`, `vec4`, `color`, `texture`
- Math: `mix`, `step`, `smoothstep`, `fract`, `floor`, `mod`, `abs`, `pow`, `clamp`, `min`, `max`, `dot`, `length`, `sin`, `cos`
- Control flow: `If`, `select`
- Inputs: `uv`, `time`, `positionLocal`, `positionWorld`, `positionView`, `positionViewDirection`, `normalLocal`, `normalWorld`, `normalView`

Node methods chain: `a.mul(b)`, `a.add(b)`, `a.sub(b)`, `a.div(b)`, `v.x`, `v.xyz`. JavaScript operators (`+`, `*`) do not work on nodes.

## Errors

Any failure puts the default `pbr` material on the object and reports `Shader module failed: <message>` in the app's material panel. `npx zee-tool validate` only checks the object file, not the module. `<message>` is one of:

| Message | Cause |
| --- | --- |
| `default export must be a function` | No `export default function`, or the default export is not a function. |
| `base must be one of standard, physical, toon, basic` | `base` is something else. |
| `params: expected an array` | `params` is not an array. |
| `params.<index>.<field>: <problem>` | A parameter definition is invalid. Problems: `expected an object` (the entry, reported as field `key`), `expected a non-empty string` (`key`, `label`), `expected one of number, color, boolean, texture` (`type`), `is required` (`default`), `expected a number` / `expected a boolean` / `expected a #rrggbb color` / `expected a string` (`default`, `min`, `max`, `step`, `description`), `expected a boolean` (`integer`). Example: `params.2.default: expected a #rrggbb color`. |
| `the default export must return an object of nodes` | The factory returned `undefined`, an array or a non-object. |
| `returned key "<key>" is not one of colorNode, normalNode, roughnessNode, metalnessNode, emissiveNode, opacityNode, positionNode` | The returned object has an unsupported key. |
| `<key>: expected a TSL node` | A returned value is not a node (for example a plain number or string). Wrap numbers with `tsl.float(...)`. |

Other messages come straight from JavaScript or three.js: a syntax error in the file, an `import` statement (`Cannot use import statement` or a failed import), `<name> is not a function` for a `tsl` name that does not exist, or the error thrown inside your factory. A module file that is missing fails the same way, with the import error.

Parameter warnings (not errors) for module params use the same texts as presets:

- `<key>: expected number, using default`
- `<key>: <value> is outside <min>–<max>, clamped to <clamped>`
- `<key>: "<value>" is not a #rrggbb color, using default`
- `<key>: expected color, using default`
- `<key>: expected boolean, using default`
- `<key>: expected texture, using default`
- `<key>: could not load "<ref>" (<reason>)`
- `<key>: unknown parameter, ignored`
