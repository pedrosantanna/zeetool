# Scene file schema

Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.

## SceneFile (`*.scene.json`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `version` | 1 | yes |  | Schema version. Always 1; never edit by hand. |
| `id` | string | yes |  | Kebab-case identifier; must match the file name without .scene.json. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `name` | string | yes |  | Human-readable name shown in the inventory. |
| `instances` | object[] | no | `[]` | Objects placed in the scene. |
| `camera` | object | no | `{"projection":"perspective","fov":45,"position":[3,2.2,3],"target":[0,0.5,0]}` | Scene camera. |
| `lighting` | object | no | `{"preset":"studio","intensity":1,"rotation":0}` | Light rig. |
| `environment` | object | no | `{"kind":"studio","intensity":1,"background":"color","color":"#1e1e1e","blur":0.4}` | Environment lighting and background. |
| `post` | object | no | `{"effects":[]}` | Post-processing. |
| `timeline` | object | no | `{"duration":4,"fps":30,"loop":true,"tracks":[]}` | Animation timeline. |
| `look` | object | no |  | View look: style, background, key light, outlines and cast shadow. Absent keeps the scene appearance. |

## instances[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case instance id, unique within the scene. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `object` | string | yes |  | Object file path relative to the scene file, e.g. ../objects/hero.object.json. (min length 1) |
| `transform` | object | no | `{"position":[0,0,0],"rotation":[0,0,0],"scale":[1,1,1]}` | Instance transform, applied on top of the object transform. |
| `materials` | array of the variant tables below | no |  | Overrides the object materials when present. |
| `visible` | boolean | no | `true` | Whether the instance is shown. |
| `animation` | object \| null | no |  | Animation played by this instance; overrides the object's activeAnimation. null stops it. |

## camera

Scene camera.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `projection` | "perspective" \| "orthographic" | no | `"perspective"` | Camera projection. |
| `fov` | number | no | `45` | Vertical field of view in degrees, 10 to 120. (min 10) |
| `position` | [number, number, number] | no | `[3,2.2,3]` | Camera position [x, y, z]. |
| `target` | [number, number, number] | no | `[0,0.5,0]` | Point the camera looks at [x, y, z]. |

## lighting

Light rig.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `preset` | "studio" \| "softbox" \| "rim" \| "flat" \| "dramatic" \| "outdoor" \| "none" | no | `"studio"` | Light rig preset. |
| `intensity` | number | no | `1` | Light intensity multiplier, 0 to 10. (min 0) |
| `rotation` | number | no | `0` | Rig rotation around Y in degrees. |

## environment

Environment lighting and background.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "studio" \| "sky" \| "hdri" \| "none" | no | `"studio"` | Environment: studio, sky, hdri (needs hdri) or none. |
| `hdri` | string | no |  | HDR/EXR path relative to the scene file; required when kind is hdri. (min length 1) |
| `intensity` | number | no | `1` | Environment light intensity, 0 to 10. (min 0) |
| `background` | "environment" \| "color" \| "transparent" | no | `"color"` | Background: the environment, a flat color or transparent. |
| `color` | string | no | `"#1e1e1e"` | Background color as #rrggbb (used when background is color). (pattern `^#[0-9a-fA-F]{6}$`) |
| `blur` | number | no | `0.4` | Background blur, 0 to 1. (min 0) |

## post

Post-processing.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `effects` | array of the variant tables below | no | `[]` | Post-processing effects, applied in order. |

## timeline

Animation timeline.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `duration` | number | no | `4` | Length in seconds, 0.1 to 600. (min 0.1) |
| `fps` | 24 \| 30 \| 60 | no | `30` | Frames per second: 24, 30 or 60. |
| `loop` | boolean | no | `true` | Whether playback wraps around. |
| `tracks` | object[] | no | `[]` | Animation tracks. |

## look

View look: style, background, key light, outlines and cast shadow. Absent keeps the scene appearance.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `style` | "source" \| "illustration" \| "lineart" \| "sketch" \| "grain" \| "toon" \| "paint" \| "drybrush" \| "screentone" \| "pixel" \| "sprite" \| "retro" \| "dither" \| "subsurface" \| "vinyl" \| "clay" \| "felt" \| "lowpoly" \| "gradient" \| "poster" \| "riso" \| "ink" \| "duotone" \| "hatch" \| "wire" \| "hologram" \| "nocturne" \| "ocean" | no | `"source"` | Style: material, light rig, ground, background and post together ("source" keeps the materials). See the style catalog; the legacy "plush" reads as "felt". |
| `background` | "auto" \| object | no | `"auto"` | "auto" uses the stage background and derives its dark tone; or an explicit { color, dark }. |
| `light` | object | no | `{"azimuth":-30,"elevation":62,"followCamera":false}` | One key light by azimuth and elevation. |
| `outline` | object | no | `{"enabled":true,"width":1.25,"crease":35,"color":"#1a1714"}` | Outlines from object id, normal creases and depth jumps. |
| `shadow` | "flat" \| "contact" \| "none" | no | `"flat"` | Cast shadow: "flat" projects the meshes onto the ground in the background dark tone, "contact" is a soft blob, "none". |
| `params` | object | no |  | Style parameters keyed <group>.<key> (e.g. "material.shade", "light:key.azimuth", "post:grain.amount"); only values that differ from the style defaults are stored. |
| `explode` | object | no |  | Exploded view: the parts (direct children or userData.part groups of an object, the instances of a scene) spread along an axis in sorted order about the centre. Deterministic; included in renders. |

## instances[].transform

Instance transform, applied on top of the object transform.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `position` | [number, number, number] | no | `[0,0,0]` | Position [x, y, z]. |
| `rotation` | [number, number, number] | no | `[0,0,0]` | Rotation [x, y, z] in degrees. |
| `scale` | [number, number, number] | no | `[1,1,1]` | Scale [x, y, z]. |

## instances[].materials[] (preset `pbr` | `toon` | `pixel` | `matcap` | `clay` | `glass` | `illustration` | `plush`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `preset` | "pbr" \| "toon" \| "pixel" \| "matcap" \| "clay" \| "glass" \| "illustration" \| "plush" | yes |  | Built-in shader preset. |
| `params` | object | no | `{}` | Parameter values by key; missing keys use the preset or module defaults. |

## instances[].materials[] (has `module`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `module` | string | yes |  | Path to a custom shader module (*.tsl.js), relative to the object file. |
| `params` | object | no | `{}` | Parameter values by key; missing keys use the preset or module defaults. |

## instances[].materials[] (has `graph`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `graph` | object | yes |  | Node graph compiled to a standard node material. |

## post.effects[] (kind `bloom`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "bloom" | yes |  | Glow around bright areas. |
| `strength` | number | yes |  | Bloom strength, 0 to 3. (min 0) |
| `radius` | number | yes |  | Bloom radius, 0 to 1. (min 0) |
| `threshold` | number | yes |  | Luminance above which pixels bloom, 0 to 1. (min 0) |

## post.effects[] (kind `vignette`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "vignette" | yes |  | Darkened frame edges. |
| `amount` | number | yes |  | Edge darkening, 0 to 1. (min 0) |
| `softness` | number | yes |  | Falloff softness, 0 to 1. (min 0) |

## post.effects[] (kind `colorGrade`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "colorGrade" | yes |  | Exposure, contrast and saturation adjustment. |
| `exposure` | number | yes |  | Exposure in stops, -5 to 5. (min -5) |
| `contrast` | number | yes |  | Contrast, 0 to 2 (1 = unchanged). (min 0) |
| `saturation` | number | yes |  | Saturation, 0 to 2 (1 = unchanged). (min 0) |

## post.effects[] (kind `pixelate`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "pixelate" | yes |  | Blocky low-resolution look. |
| `size` | integer | yes |  | Block size in pixels (integer, 1 to 64). (min 1) |

## post.effects[] (kind `grain`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "grain" | yes |  | Film grain noise. |
| `amount` | number | yes |  | Grain amount, 0 to 1. (min 0) |

## timeline.tracks[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `target` | string | yes |  | Animated property: instance:<id>.position\|rotation\|scale, camera.position\|target\|fov, lighting.rotation\|intensity or environment.intensity. (pattern `^(instance:[a-z0-9][a-z0-9-]*\.(position\|rotation\|scale)\|camera\.(position\|target\|fov)\|lighting\.(rotation\|intensity)\|environment\.intensity)$`) |
| `keys` | object[] | yes |  | Keyframes; sorted by time on evaluation. |

## look.light

One key light by azimuth and elevation.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `azimuth` | number | no | `-30` | Key light azimuth in degrees around +Y (0 = from +Z, 90 = from +X). (min -360) |
| `elevation` | number | no | `62` | Key light elevation in degrees above the ground. (min 1) |
| `followCamera` | boolean | no | `false` | Keep the light angle relative to the camera while orbiting. |

## look.outline

Outlines from object id, normal creases and depth jumps.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `enabled` | boolean | no | `true` | Draw screen-space outlines. |
| `width` | number | no | `1.25` | Line width in CSS px (output px in renders). (min 0) |
| `crease` | number | no | `35` | Faces of one part meeting at this angle (degrees) or more draw a crease line. (min 1) |
| `color` | string | no | `"#1a1714"` | Line color as #rrggbb. (pattern `^#[0-9a-fA-F]{6}$`) |

## look.explode

Exploded view: the parts (direct children or userData.part groups of an object, the instances of a scene) spread along an axis in sorted order about the centre. Deterministic; included in renders.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `amount` | number | no | `0` | 0 keeps the parts assembled; 1 about doubles their spread along the axis; up to 4. (min 0) |
| `axis` | "x" \| "y" \| "z" | no | `"y"` | Axis the parts spread along, in the object (or scene) space. |

## instances[].materials[].graph

Node graph compiled to a standard node material.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `nodes` | object[] | yes |  | Graph nodes (at most 128, exactly one of type output). |
| `edges` | object[] | no | `[]` | Connections from an output port to an input port. |
| `output` | string | yes |  | Id of the output node. |

## timeline.tracks[].keys[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `t` | number | yes |  | Time in seconds, within [0, timeline.duration]. (min 0) |
| `value` | number \| [number, number, number] | yes |  | Number for fov, lighting and environment targets; [x, y, z] for position, rotation, scale and camera.target. |
| `ease` | "linear" \| "ease-in" \| "ease-out" \| "ease-in-out" \| "step" | no | `"linear"` | Easing from this key to the next: linear, ease-in, ease-out, ease-in-out or step. |

## instances[].materials[].graph.nodes[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case node id, unique in the graph. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `type` | "uv" \| "time" \| "position" \| "normal" \| "color" \| "float" \| "vec3" \| "texture" \| "noise" \| "fresnel" \| "mix" \| "add" \| "multiply" \| "subtract" \| "step" \| "smoothstep" \| "sin" \| "remap" \| "output" | yes |  | Node type; its ports and params are declared by GRAPH_NODES in the engine. |
| `params` | object | no | `{}` | Param values and the values of unconnected inputs, by key. |
| `position` | [number, number] | yes |  | Editor position [x, y]; ignored by the compiler. |

## instances[].materials[].graph.edges[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes |  | Source `<nodeId>.<output port>`. |
| `to` | string | yes |  | Target `<nodeId>.<input port>`; an input takes at most one edge. |

## Track targets and eases

A track `target` must match `^(instance:[a-z0-9][a-z0-9-]*\.(position|rotation|scale)|camera\.(position|target|fov)|lighting\.(rotation|intensity)|environment\.intensity)$`. Targets ending in `.position`, `.rotation`, `.scale` or `.target` take `[x, y, z]` values; all others take a number.

Eases: `linear`, `ease-in`, `ease-out`, `ease-in-out`, `step`.
