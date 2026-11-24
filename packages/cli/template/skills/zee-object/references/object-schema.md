# Object file schema

Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.

## ObjectFile (`*.object.json`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `version` | 2 | yes |  | Schema version. Always 2; never edit by hand. Version 1 files are migrated on load. |
| `id` | string | yes |  | Kebab-case identifier; must match the file name without .object.json. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `name` | string | yes |  | Human-readable name shown in the inventory. |
| `mesh` | one of the variant tables below | yes |  | Mesh source: a primitive, a GLB reference or a procedural operation tree. |
| `transform` | object | no | `{"position":[0,0,0],"rotation":[0,0,0],"scale":[1,1,1]}` | Object transform. |
| `materials` | array of the variant tables below | no | `[]` | Shader materials. [] keeps the mesh materials (GLB) or the default grey PBR; otherwise materials[0] applies to the whole object. |
| `rig` | null | no | `null` | Reserved for Phase 3. Keep as null. |
| `deformers` | any[] | no | `[]` | Reserved for Phase 3. Keep as []. |
| `animations` | any[] | no | `[]` | Reserved for Phase 3. Keep as []. |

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

## transform

Object transform.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `position` | [number, number, number] | no | `[0,0,0]` | Position [x, y, z]. |
| `rotation` | [number, number, number] | no | `[0,0,0]` | Rotation [x, y, z] in degrees. |
| `scale` | [number, number, number] | no | `[1,1,1]` | Scale [x, y, z]. |

## materials[] (preset `pbr` | `toon` | `pixel` | `matcap` | `clay` | `glass`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |  | Kebab-case material id, unique in the object. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `preset` | "pbr" \| "toon" \| "pixel" \| "matcap" \| "clay" \| "glass" | yes |  | Built-in shader preset. |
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

## materials[].graph

Node graph compiled to a standard node material.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `nodes` | object[] | yes |  | Graph nodes (at most 128, exactly one of type output). |
| `edges` | object[] | no | `[]` | Connections from an output port to an input port. |
| `output` | string | yes |  | Id of the output node. |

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
