# Object file schema

Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.

## ObjectFile (`*.object.json`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `version` | 3 | yes |  | Schema version. Always 3; never edit by hand. Version 1 and 2 files are migrated on load. |
| `id` | string | yes |  | Kebab-case identifier; must match the file name without .object.json. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `name` | string | yes |  | Human-readable name shown in the inventory. |
| `mesh` | one of the variant tables below | yes |  | Mesh source: a primitive, a GLB reference, a procedural operation tree, a generated character or a code-modeled module. |
| `transform` | object | no | `{"position":[0,0,0],"rotation":[0,0,0],"scale":[1,1,1]}` | Object transform. |
| `materials` | array of the variant tables below | no | `[]` | Shader materials. [] keeps the mesh materials (GLB) or the default grey PBR; otherwise materials[0] applies to the whole object. |
| `rig` | one of the variant tables below \| null | no | `null` | Skeleton: null (none), { kind: "procedural" } for character meshes or { kind: "glb", humanoid } for a GLB rig. |
| `deformers` | array of the variant tables below | no | `[]` | Deformers applied to the mesh, in order. |
| `animations` | object[] | no | `[]` | Animations available on this object. |
| `activeAnimation` | string \| null | no | `null` | Id of the animation that plays by default, or null. Must match an animations[].id. |
| `look` | object | no |  | View look: style, background, key light, outlines and cast shadow. Absent keeps the default appearance. |
| `adapt` | array of the variant tables below | no |  | Mesh adaptation ops (facet, simplify, smooth, round, inflate, snapColors) applied in order after the mesh loads, whatever its source, and before materials. See the zee-style skill. Absent keeps the mesh as loaded. |
| `motion` | object | no |  | Entry and idle motion of the parts. Absent plays neither. Pure functions of time, so renders are deterministic. |

## mesh (kind `primitive`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "primitive" | yes |  |  |
| `primitive` | "box" \| "sphere" \| "cylinder" \| "plane" \| "torus" | yes |  | Built-in shape: box, sphere, cylinder, plane or torus. |
| `size` | [number, number, number] | no |  | Dimensions [x, y, z] in scene units. |
| `segments` | integer | no |  | Radial or width segment count (integer, at least 3). (min 3) |

## mesh (kind `glb`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "glb" | yes |  |  |
| `src` | string | yes |  | Path to the GLB file, relative to the object file. (min length 1) |

## mesh (kind `procedural`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "procedural" | yes |  |  |
| `root` | object, same shape as `mesh.root` (see its tables) | yes |  | Root of the mesh operation tree (max 16 levels, 64 nodes). See the zee-mesh skill for the operation tree. |

## mesh (kind `character`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "character" | yes |  |  |
| `style` | "stylized" \| "realistic" \| "videogame" | yes |  | Look of the generated body: stylized, realistic or videogame. |
| `params` | object | no | `{"height":0.5,"build":0.5,"genderPresentation":0,"headScale":0.5,"legLength":0.5,"shoulderWidth":0.5}` | Body proportions. All 0 to 1 except genderPresentation (-1 to 1). |
| `skin` | string | no | `"#e8b996"` | Skin color as #rrggbb. (pattern `^#[0-9a-fA-F]{6}$`) |
| `outfit` | string | no | `"#3b5bdb"` | Outfit color as #rrggbb. (pattern `^#[0-9a-fA-F]{6}$`) |

## mesh (kind `model`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "model" | yes |  |  |
| `module` | string | yes |  | Path to a code-modeled object module (*.model.js, no imports, `export default function build(kit, params)` returning a THREE.Group), relative to the object file. See the zee-mesh skill. |
| `params` | object | no |  | Values passed to build(kit, params) as `params`; the module decides their meaning and defaults. |

## transform

Object transform.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `position` | [number, number, number] | no | `[0,0,0]` | Position [x, y, z]. |
| `rotation` | [number, number, number] | no | `[0,0,0]` | Rotation [x, y, z] in degrees. |
| `scale` | [number, number, number] | no | `[1,1,1]` | Scale [x, y, z]. |

## materials[] (preset `pbr` | `toon` | `pixel` | `matcap` | `clay` | `glass` | `illustration` | `plush`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `preset` | "pbr" \| "toon" \| "pixel" \| "matcap" \| "clay" \| "glass" \| "illustration" \| "plush" | yes |  | Built-in shader preset. |
| `params` | object | no | `{}` | Parameter values by key; missing keys use the preset or module defaults. |

## materials[] (has `module`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `module` | string | yes |  | Path to a custom shader module (*.tsl.js), relative to the object file. |
| `params` | object | no | `{}` | Parameter values by key; missing keys use the preset or module defaults. |

## materials[] (has `graph`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `graph` | object | yes |  | Node graph compiled to a standard node material. |

## deformers[] (kind `bend`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "bend" | yes |  | Bends the mesh around an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the bend runs along. |
| `angle` | number | yes |  | Bend angle in degrees. |
| `center` | number | yes |  | Position along the axis where the bend is centered. |
| `extent` | number | yes |  | Length along the axis over which the bend applies. |

## deformers[] (kind `twist`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "twist" | yes |  | Twists the mesh around an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the twist runs along. |
| `angle` | number | yes |  | Total twist angle in degrees across the extent. |
| `extent` | number | yes |  | Length along the axis over which the twist applies. |

## deformers[] (kind `taper`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "taper" | yes |  | Scales the cross-section along an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the taper runs along. |
| `amount` | number | yes |  | Taper amount, -1 to 1. (min -1) |
| `extent` | number | yes |  | Length along the axis over which the taper applies. |

## deformers[] (kind `lattice`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "lattice" | yes |  | Free-form lattice deformation. |
| `resolution` | [integer, integer, integer] | yes |  | Lattice points per axis [x, y, z], each an integer from 2 to 6. |
| `offsets` | [number, number, number][] | yes |  | One [x, y, z] offset per lattice point; length is the product of the resolution. |

## animations[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case animation id, unique within the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `source` | one of the variant tables below | yes |  | Where the animation comes from. |
| `speed` | number | no | `1` | Playback speed multiplier, 0.1 to 4. (min 0.1) |
| `loop` | boolean | no | `true` | Whether the animation repeats. |

## look

View look: style, background, key light, outlines and cast shadow. Absent keeps the default appearance.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `style` | "source" \| "illustration" \| "lineart" \| "sketch" \| "grain" \| "toon" \| "paint" \| "drybrush" \| "screentone" \| "pixel" \| "sprite" \| "retro" \| "dither" \| "subsurface" \| "vinyl" \| "clay" \| "felt" \| "lowpoly" \| "gradient" \| "poster" \| "riso" \| "ink" \| "duotone" \| "hatch" \| "wire" \| "hologram" \| "nocturne" \| "ocean" | no | `"source"` | Style: material, light rig, ground, background and post together ("source" keeps the materials). See the style catalog; the legacy "plush" reads as "felt". |
| `background` | "auto" \| object | no | `"auto"` | "auto" uses the stage background and derives its dark tone; or an explicit { color, dark }. |
| `light` | object | no | `{"azimuth":-30,"elevation":62,"followCamera":false}` | One key light by azimuth and elevation. |
| `outline` | object | no | `{"enabled":true,"width":1.25,"crease":35,"color":"#1a1714"}` | Outlines from object id, normal creases and depth jumps. |
| `shadow` | "flat" \| "contact" \| "none" | no | `"flat"` | Cast shadow: "flat" projects the meshes onto the ground in the background dark tone, "contact" is a soft blob, "none". |
| `params` | object | no |  | Style parameters keyed <group>.<key> (e.g. "material.shade", "light:key.azimuth", "post:grain.amount"); only values that differ from the style defaults are stored. |
| `explode` | object | no |  | Exploded view: the parts (direct children or userData.part groups of an object, the instances of a scene) spread along an axis in sorted order about the centre. Deterministic; included in renders. |

## adapt[] (op `facet`)

Unweld to flat per-face normals (faceted look).

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "facet" | yes |  |  |

## adapt[] (op `simplify`)

Fewer triangles through meshoptimizer; the seams of the mesh stay put.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "simplify" | yes |  |  |
| `ratio` | number | no |  | Keep this fraction of the triangles (0 to 1). Give ratio or triangles, not both. |
| `triangles` | integer | no |  | Reduce to about this many triangles per mesh. Give ratio or triangles, not both. (min 4) |

## adapt[] (op `smooth`)

Recompute smooth normals with a crease angle.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "smooth" | yes |  |  |
| `creaseAngle` | number | no | `30` | Edges whose faces meet at this angle (degrees) or more stay hard. 180 smooths everything. (min 0) |

## adapt[] (op `round`)

Bevel-like normal rounding: soft edge shading without changing the silhouette.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "round" | yes |  |  |
| `amount` | number | no | `0.5` | 0 keeps the normals, 1 uses the average normal at each position (pillow edges). (min 0) |

## adapt[] (op `inflate`)

Pushes vertices along their smooth normals for chunkier toy-like forms.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "inflate" | yes |  |  |
| `amount` | number | yes |  | Push distance as a fraction of the largest size of the object (0.02 = 2%). Negative shrinks. (min -0.2) |

## adapt[] (op `snapColors`)

Snaps vertex colours, material base colours and kit colours to the nearest palette colour.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "snapColors" | yes |  |  |
| `palette` | string \| string[] | yes |  | A named built-in palette (see the zee-style skill) or a list of #rrggbb colours. |

## motion

Entry and idle motion of the parts. Absent plays neither. Pure functions of time, so renders are deterministic.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `entry` | boolean | no | `true` | Drop the parts in on a spring when the object is shown (parts tagged userData.entryDelay in a *.model.js; otherwise the whole object). |
| `idle` | boolean | no | `true` | After the entry, play each node's userData.idle(node, t), or a gentle bob when the object has none. |

## mesh.root (op `primitive`)

A primitive leaf.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "primitive" | yes |  |  |
| `primitive` | "box" \| "sphere" \| "cylinder" \| "plane" \| "torus" | yes |  | Built-in shape: box, sphere, cylinder, plane or torus. |
| `size` | [number, number, number] | no |  | Dimensions [x, y, z], same mapping as mesh.kind primitive. |
| `segments` | integer | no |  | Radial or width segment count (integer, at least 3). (min 3) |

## mesh.root (op `union` | `subtract` | `intersect`)

A boolean (CSG) node.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "union" \| "subtract" \| "intersect" | yes |  | Boolean operation applied as a op b. |
| `a` | object, same shape as `mesh.root` (see its tables) | yes |  | Left operand. |
| `b` | object, same shape as `mesh.root` (see its tables) | yes |  | Right operand (subtracted from a for subtract). |

## mesh.root (op `transform`)

Moves, rotates or scales a subtree.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "transform" | yes |  |  |
| `of` | object, same shape as `mesh.root` (see its tables) | yes |  | The operation to transform. |
| `position` | [number, number, number] | no |  | Translation [x, y, z]. |
| `rotation` | [number, number, number] | no |  | Rotation [x, y, z] in degrees (XYZ order). |
| `scale` | [number, number, number] | no |  | Scale [x, y, z]. |

## mesh.root (op `extrude`)

Extrudes a 2D profile.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "extrude" | yes |  |  |
| `profile` | [number, number][] | yes |  | Closed 2D outline [[x, y], ...] in the XY plane, at least 3 points. |
| `depth` | number | yes |  | Extrusion depth along z, centered on the origin. |
| `bevel` | number | no |  | Bevel size; 0 or absent means no bevel. (min 0) |

## mesh.params

Body proportions. All 0 to 1 except genderPresentation (-1 to 1).

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `height` | number | no | `0.5` | Body height, 0 (short) to 1 (tall). (min 0) |
| `build` | number | no | `0.5` | Body build, 0 (slim) to 1 (heavy). (min 0) |
| `genderPresentation` | number | no | `0` | Continuous body-shape axis from -1 to 1; 0 is neutral. (min -1) |
| `headScale` | number | no | `0.5` | Head size, 0 to 1. (min 0) |
| `legLength` | number | no | `0.5` | Leg length relative to the torso, 0 to 1. (min 0) |
| `shoulderWidth` | number | no | `0.5` | Shoulder width, 0 to 1. (min 0) |

## materials[].graph

Node graph compiled to a standard node material.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `nodes` | object[] | yes |  | Graph nodes (at most 128, exactly one of type output). |
| `edges` | object[] | no | `[]` | Connections from an output port to an input port. |
| `output` | string | yes |  | Id of the output node. |

## animations[].source (kind `loop`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "loop" | yes |  | A built-in procedural loop. |
| `loop` | "idle" \| "walk" \| "run" \| "jump" \| "wave" \| "dance" | yes |  | Loop name. |

## animations[].source (kind `glb`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "glb" | yes |  | A clip stored in the GLB. |
| `clip` | string | yes |  | Clip name in the GLB. (min length 1) |

## animations[].source (kind `motion`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "motion" | yes |  | A whole-object motion preset that moves the object root; works for any object, rigged or not. |
| `motion` | "spin" \| "float" \| "bounce" \| "sway" \| "pulse" | yes |  | Motion name: spin, float, bounce, sway or pulse. |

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

## materials[].graph.nodes[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case node id, unique in the graph. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `type` | "uv" \| "time" \| "position" \| "normal" \| "color" \| "float" \| "vec3" \| "texture" \| "noise" \| "fresnel" \| "mix" \| "add" \| "multiply" \| "subtract" \| "step" \| "smoothstep" \| "sin" \| "remap" \| "output" | yes |  | Node type; its ports and params are declared by GRAPH_NODES in the engine. |
| `params` | object | no | `{}` | Param values and the values of unconnected inputs, by key. |
| `position` | [number, number] | yes |  | Editor position [x, y]; ignored by the compiler. |

## materials[].graph.edges[]

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes |  | Source `<nodeId>.<output port>`. |
| `to` | string | yes |  | Target `<nodeId>.<input port>`; an input takes at most one edge. |
