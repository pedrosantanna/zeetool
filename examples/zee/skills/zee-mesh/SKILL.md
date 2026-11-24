---
name: zee-mesh
description: Build procedural meshes for Zee Tool objects from primitives, boolean (CSG) operations, transforms and extruded profiles.
---

# zee-mesh

Model hard-surface shapes without a GLB: an object with `mesh.kind: "procedural"` holds a tree of operations that the engine evaluates into one mesh.

## When to use

- The user asks for a shape that is a combination of simple solids: a bracket, a gear blank, a plate with holes, a rounded block.
- The user wants a 2D outline (logo, letter, badge) turned into a solid.
- An existing procedural object needs a hole, a cut or a different size.

For a single box, sphere, cylinder, plane or torus, use `mesh.kind: "primitive"` (see the `zee-object` skill). For organic or sculpted shapes, use a GLB.

## Workflow

1. Open or create `zee/objects/<id>.object.json` (see `zee-object`). Set `"mesh": { "kind": "procedural", "root": <MeshOp> }`.
2. Build `root` from the bottom up: leaves are `primitive` or `extrude`; `transform` places a subtree; `union`, `subtract` and `intersect` combine two subtrees (`a` op `b`).
3. Run `npx zee-tool validate` and fix every problem it prints.
4. Look at the object in the running app (`npx zee-tool dev`), or render it once: `npx zee-tool render <id> --preset hd` (see the `zee-render` skill).
5. Adjust sizes and positions, and repeat from step 3.

Every field of every op: `references/mesh-ops.md`.

## Rules

- The tree is at most 16 levels deep and 64 nodes. Keep it small: a transform counts as a node.
- Primitive `size` is `[x, y, z]` (default `[1, 1, 1]`), mapped per primitive:
  - `box`: width x, height y, depth z.
  - `sphere`: diameter x (radius is x / 2).
  - `cylinder`: diameter x, height y, axis along y. The z value is ignored.
  - `plane`: width x, height y. It has no volume; do not use it in booleans.
  - `torus`: ring diameter x, tube diameter y / 2. The z value is ignored.
- `segments` (integer, at least 3, default 32) sets the roundness of sphere, cylinder and torus. Use 24 or more for smooth holes.
- `transform` applies scale, then rotation, then position. `rotation` is in degrees, XYZ order. All three fields are optional.
- `extrude`: `profile` is a closed outline of at least 3 `[x, y]` points in the XY plane (do not repeat the first point). The solid is centered on the origin along z, `depth` thick. `bevel` is optional; 0 or absent means sharp edges.
- `subtract` removes `b` from `a`. Make the cutter longer than the part it cuts, so its ends do not sit on the part's faces.
- A cylinder points along y. To drill along z, rotate it `[90, 0, 0]`; to drill along x, rotate it `[0, 0, 90]`.
- Unknown keys are rejected. Write valid JSON.
- Do not hand-edit the result: the app and CLI rebuild the mesh from the tree each time.

## Example: bracket with two holes

An L bracket: two boxes joined, then two cylinders (rotated 90 degrees on X so they point along z) drilled through the flat bar. The same file is in `examples/zee/objects/csg-bracket.object.json`.

```json
{
  "version": 3,
  "id": "csg-bracket",
  "name": "CSG Bracket",
  "mesh": {
    "kind": "procedural",
    "root": {
      "op": "subtract",
      "a": {
        "op": "subtract",
        "a": {
          "op": "union",
          "a": { "op": "primitive", "primitive": "box", "size": [3, 0.6, 0.4] },
          "b": {
            "op": "transform",
            "of": { "op": "primitive", "primitive": "box", "size": [0.6, 2, 0.4] },
            "position": [-1.2, 0.7, 0]
          }
        },
        "b": {
          "op": "transform",
          "of": { "op": "primitive", "primitive": "cylinder", "size": [0.3, 1, 1], "segments": 24 },
          "position": [0.1, 0, 0],
          "rotation": [90, 0, 0]
        }
      },
      "b": {
        "op": "transform",
        "of": { "op": "primitive", "primitive": "cylinder", "size": [0.3, 1, 1], "segments": 24 },
        "position": [1, 0, 0],
        "rotation": [90, 0, 0]
      }
    }
  },
  "transform": { "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1] },
  "materials": [],
  "rig": null,
  "deformers": [],
  "animations": [],
  "activeAnimation": null
}
```

## Example: extruded triangle badge

A beveled triangle, 0.3 thick, with a round hole cut through its center.

```json
{
  "version": 3,
  "id": "badge",
  "name": "Badge",
  "mesh": {
    "kind": "procedural",
    "root": {
      "op": "subtract",
      "a": {
        "op": "extrude",
        "profile": [[-1, -0.8], [1, -0.8], [0, 0.9]],
        "depth": 0.3,
        "bevel": 0.05
      },
      "b": {
        "op": "transform",
        "of": { "op": "primitive", "primitive": "cylinder", "size": [0.4, 1, 1], "segments": 32 },
        "position": [0, -0.1, 0],
        "rotation": [90, 0, 0]
      }
    }
  },
  "transform": { "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1] },
  "materials": [],
  "rig": null,
  "deformers": [],
  "animations": [],
  "activeAnimation": null
}
```

## Troubleshooting

- `procedural mesh is empty` (warning): the tree produced no triangles. A `subtract` removed everything, or an `intersect` found no overlap. Check that the operands overlap and that `b` does not swallow `a`.
- `mesh op tree is N levels deep (max 16)`: flatten the tree, for example union leaves side by side instead of nesting them.
- `mesh op tree has N nodes (max 64)`: reduce repeated parts, or model fewer details.
- `mesh.root: Invalid input`: a node matches none of the four shapes. Check `op` spelling (`primitive`, `union`, `subtract`, `intersect`, `transform`, `extrude`) and that each shape has its required fields.
- `Unrecognized key`: a field is misspelled or belongs to a different `op`.
- `profile: Too small: expected array to have >=3 items`: an extrude needs at least 3 points.
- `depth: Too small`: `depth` must be greater than 0.
- Holes look rough: raise `segments` on the cutter. Holes go the wrong way: change the cutter's `rotation` (a cylinder points along y).
- Faces flicker where a cut ends exactly on a surface: make the cutter longer than the part.
