# Object file schema

Generated from the zod schema by `pnpm docs:schema`. Do not edit by hand.

## ObjectFile (`*.object.json`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `version` | 1 | yes |  | Schema version. Always 1; never edit by hand. |
| `id` | string | yes |  | Kebab-case identifier; must match the file name without .object.json. (pattern `^[a-z0-9][a-z0-9-]*$`) |
| `name` | string | yes |  | Human-readable name shown in the inventory. |
| `mesh` | object (see the mesh tables) | yes |  | Mesh source: a primitive or a GLB reference. |
| `transform` | object | no | `{"position":[0,0,0],"rotation":[0,0,0],"scale":[1,1,1]}` | Object transform. |
| `materials` | any[] | no | `[]` | Reserved for Phase 1. Keep as []. |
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

## transform

Object transform.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `position` | [number, number, number] | no | `[0,0,0]` | Position [x, y, z]. |
| `rotation` | [number, number, number] | no | `[0,0,0]` | Rotation [x, y, z] in degrees. |
| `scale` | [number, number, number] | no | `[1,1,1]` | Scale [x, y, z]. |
