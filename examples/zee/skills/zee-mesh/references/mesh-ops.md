# Mesh op reference

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

A procedural mesh is `{ "kind": "procedural", "root": <MeshOp> }`. A `MeshOp` is one of the 4 node shapes below, told apart by `op`. Fields typed `MeshOp` hold a nested node. A tree may be at most 16 levels deep and have at most 64 nodes (every op counts as one node).

## MeshOp (op `primitive`)

A primitive leaf.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "primitive" | yes |  |  |
| `primitive` | "box" \| "sphere" \| "cylinder" \| "plane" \| "torus" | yes |  | Built-in shape: box, sphere, cylinder, plane or torus. |
| `size` | [number, number, number] | no |  | Dimensions [x, y, z], same mapping as mesh.kind primitive. |
| `segments` | integer | no |  | Radial or width segment count (integer, at least 3). (min 3) |

## MeshOp (op `union` | `subtract` | `intersect`)

A boolean (CSG) node.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "union" \| "subtract" \| "intersect" | yes |  | Boolean operation applied as a op b. |
| `a` | object, same shape as `MeshOp` (see its tables) | yes |  | Left operand. |
| `b` | object, same shape as `MeshOp` (see its tables) | yes |  | Right operand (subtracted from a for subtract). |

## MeshOp (op `transform`)

Moves, rotates or scales a subtree.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "transform" | yes |  |  |
| `of` | object, same shape as `MeshOp` (see its tables) | yes |  | The operation to transform. |
| `position` | [number, number, number] | no |  | Translation [x, y, z]. |
| `rotation` | [number, number, number] | no |  | Rotation [x, y, z] in degrees (XYZ order). |
| `scale` | [number, number, number] | no |  | Scale [x, y, z]. |

## MeshOp (op `extrude`)

Extrudes a 2D profile.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `op` | "extrude" | yes |  |  |
| `profile` | [number, number][] | yes |  | Closed 2D outline [[x, y], ...] in the XY plane, at least 3 points. |
| `depth` | number | yes |  | Extrusion depth along z, centered on the origin. |
| `bevel` | number | no |  | Bevel size; 0 or absent means no bevel. (min 0) |
