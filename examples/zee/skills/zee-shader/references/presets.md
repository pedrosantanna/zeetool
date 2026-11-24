# Shader presets

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

Use a preset in an object file as `{ "id": "<kebab-id>", "preset": "<preset>", "params": { ... } }`. Missing params use the defaults below. Numbers outside their range are clamped (integers are rounded), and unknown keys are ignored, each with a warning.

Texture params take a path relative to the object file (`./wood.png`) or a built-in ref:

- `builtin:matcaps/clay.png` (Clay)
- `builtin:matcaps/studio.png` (Studio)
- `builtin:matcaps/chrome.png` (Chrome)

## PBR (`pbr`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#bfbfbf"` |  |  |
| `metalness` | Metalness | number | `0` | 0 to 1 | 0.01 |
| `roughness` | Roughness | number | `0.5` | 0 to 1 | 0.01 |
| `emissive` | Emissive | color | `"#000000"` |  |  |
| `emissiveIntensity` | Emissive intensity | number | `0` | 0 to 10 | 0.1 |

## Toon (`toon`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#4f9dff"` |  |  |
| `bands` | Bands | number | `3` | 2 to 8 (integer) | 1 |
| `rimAmount` | Rim amount | number | `0.25` | 0 to 1 | 0.01 |
| `rimColor` | Rim color | color | `"#ffffff"` |  |  |
| `outlineWidth` | Outline width | number | `0.015` | 0 to 0.1 | 0.001 |
| `outlineColor` | Outline color | color | `"#111111"` |  |  |
| `softness` | Softness | number | `0` | 0 to 1 | 0.01 |
| `outlinePx` | Outline px | number | `0` | 0 to 12 | 0.25 |

## Pixel (`pixel`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#e07a5f"` |  |  |
| `levels` | Levels | number | `4` | 2 to 16 (integer) | 1 |
| `pixelSize` | Pixel size | number | `4` | 1 to 16 (integer) | 1 |
| `dither` | Dither | boolean | `true` |  |  |

## Matcap (`matcap`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `matcap` | Matcap | texture | `"builtin:matcaps/clay.png"` |  |  |
| `color` | Tint | color | `"#ffffff"` |  |  |

## Clay (`clay`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#c9b7a5"` |  |  |
| `roughness` | Roughness | number | `0.85` | 0.5 to 1 | 0.01 |
| `rim` | Rim | number | `0.15` | 0 to 1 | 0.01 |

## Glass (`glass`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#ffffff"` |  |  |
| `transmission` | Transmission | number | `1` | 0 to 1 | 0.01 |
| `roughness` | Roughness | number | `0.05` | 0 to 1 | 0.01 |
| `ior` | IOR | number | `1.5` | 1 to 2.333 | 0.01 |
| `thickness` | Thickness | number | `0.5` | 0 to 5 | 0.05 |

## Illustration (`illustration`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#ffb59e"` |  |  |
| `shade` | Shade | number | `0.56` | 0 to 1 | 0.01 |
| `k` | Dark mix | number | `0.36` | 0 to 1 | 0.01 |
| `tint` | Ambient tint | number | `0.5` | 0 to 1 | 0.01 |
| `softness` | Softness | number | `0` | 0 to 1 | 0.01 |

## Plush (`plush`)

| Param | Label | Type | Default | Range | Step |
| --- | --- | --- | --- | --- | --- |
| `color` | Color | color | `"#f2b8c6"` |  |  |
| `bands` | Bands | number | `3` | 2 to 8 (integer) | 1 |
| `contrast` | Contrast | number | `0.3` | 0 to 1 | 0.01 |
| `softness` | Softness | number | `0.35` | 0 to 1 | 0.01 |
| `rim` | Rim | number | `0.55` | 0 to 1 | 0.01 |
| `fuzz` | Fuzz | number | `0.5` | 0 to 1 | 0.01 |
| `k` | Dark mix | number | `0.2` | 0 to 1 | 0.01 |
