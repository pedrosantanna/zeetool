---
name: zee-mesh
description: Build meshes for Zee Tool objects without a GLB - procedural operation trees (primitives, boolean CSG, transforms, extruded profiles) or code-modeled objects (a *.model.js module built from a small modelling kit, with palette colours, entry delays and idle motion).
---

# zee-mesh

Model shapes without a GLB, in one of two ways:

- `mesh.kind: "procedural"`: a JSON tree of operations that the engine evaluates into one mesh (hard-surface parts, holes, booleans).
- `mesh.kind: "model"`: a code-modeled object, a `*.model.js` module that builds a group of coloured parts from a modelling kit (illustration props, multi-colour objects, anything with moving parts). See "Code-modeled objects" below.

## When to use

- The user asks for a shape that is a combination of simple solids: a bracket, a gear blank, a plate with holes, a rounded block.
- The user wants a 2D outline (logo, letter, badge) turned into a solid.
- An existing procedural object needs a hole, a cut or a different size.

- The user wants an illustration-style object made of several coloured parts (a shop, a bag, a lamp post), or parts that drop in on entry and move at rest: write a code-modeled object.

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

An L bracket: two boxes joined, then two cylinders (rotated 90 degrees on X so they point along z) drilled through the flat bar. The e2e fixture workspace holds the same file at `packages/app/e2e/fixtures/workspace/objects/csg-bracket.object.json`.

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

## Code-modeled objects

A code-modeled object is a plain ES module next to the object file. The engine runs it in the browser (app, renders, exports) and in Node (`zee-tool validate`, tests) and uses the group it returns as the mesh.

```json
"mesh": { "kind": "model", "module": "./lamp.model.js", "params": { "height": 2.4 } }
```

- `module` is relative to the object file and must end with `.model.js`. `params` is optional: numbers, booleans and strings passed to the module as `params` (frozen; `{}` when absent).
- Keep `"materials": []`: every part then renders in its own kit colour. A material in `materials[0]` replaces the colours of every part.
- Edits to the module hot-reload the open object tab (the dev server sends a `model-changed` event).

### Module contract

```js
// zee/objects/lamp.model.js
export default function build(kit, params = {}) {
  const P = kit.palette;
  const h = params.height ?? 2.4;
  const g = new kit.THREE.Group();
  const post = kit.group([
    kit.cyl(0.06, 0.09, h, P.indigo[800], [0, h / 2, 0]),
    kit.block(0.5, 0.05, 0.5, P.indigo[900], [0, 0, 0], { ground: true }),
  ]);
  const lamp = kit.group([kit.sphere(0.18, P.butter[100], [0, h + 0.1, 0], { part: 'glass' })]);
  kit.collect(g, [[post, 0], [lamp, 0.2]]);            // adds the parts, tags userData.entryDelay
  g.userData.idle = (root, t) => { lamp.rotation.y = 0.1 * Math.sin(t * 1.5); };
  return g;
}
```

- No imports of any kind (`import`, `import()`, `export ... from`): the module is rejected before it runs. `kit.THREE` is three.js core for anything the kit lacks (`Shape`, `TubeGeometry`, `TorusGeometry`, `CatmullRomCurve3`, `Matrix4`, ...).
- `build` must return a `THREE.Group` (any `Object3D` is accepted) with at least one mesh. Use 1 unit = 1 metre, the object standing on y = 0, front towards +z.
- Build everything from `params` and constants: no randomness without a fixed seed, no `Date`, no DOM, no network. The same file and params always give the same object.
- `userData.idle(root, t)` (on the returned group or on any part) poses the object for idle time `t` in seconds. It must depend only on `t` (set rotations and positions, never accumulate), so renders and videos are deterministic.
- `userData.entryDelay` (seconds) on a part sets when it drops in during the entry animation. Set it with `kit.collect` or the `delay` option.
- Entry and idle play only when the object file says so: `"motion": { "entry": true, "idle": true }` (either flag can be `false`; absent plays neither). The entry drops each part from 2.2 units above its place on a bouncy spring, starting at its delay, with a squash on landing; a part resting on an earlier part rides on it. It takes the last delay plus 1.5 s. Then the idle runs: every `userData.idle(node, t)`, or a gentle bob of the whole object when there is none. Without any `entryDelay`, the whole object drops in as one part. In scenes only the idle plays, on the scene time.

### The kit

Every mesh helper returns a `Mesh` in one colour (any three.js colour; palette entries are `#RRGGBB`) and takes an options object `o` last:

| Helper | Shape |
|---|---|
| `box(w, h, d, color, pos, o)` | box centred on `pos` |
| `block(w, h, d, color, [x, y, z], o)` | box standing on `pos` (pos is the centre of the bottom face) |
| `cyl(rTop, rBottom, h, color, pos, o)` | cylinder or cone along y, centred on `pos` |
| `sphere(r, color, pos, o)` | sphere |
| `disc(r, thickness, color, pos, axis, o)` | thin cylinder whose flat face looks along `axis` (`'x'`, `'y'`, `'z'`; default `'z'`) |
| `capsule(a, b, r, color, o)` | capsule between two `Vector3` points (`kit.V(x, y, z)`) |
| `lathe([[radius, y], ...], color, pos, o)` | solid of revolution, points bottom to top |
| `extrude(shape, depth, color, o)` | `THREE.Shape` extruded along z, centred on its depth |
| `profile([[x, y], ...], width, color, pos, o)` | side-view outline (x outwards, y up) extruded `width` along x |
| `mesh(geometry, color, o)` | any geometry |
| `group(children, pos, o)` | group of parts |
| `collect(group, [[part, delay], ...])` | adds the parts, tags `userData.entryDelay`, turns frustum culling off; returns `[{ object, delay }]` |
| `mini(children)` | wraps standalone-scale parts in a group scaled by `kit.MINI` (0.4), the street-scene scale |

Options: `pos`, `rot` (radians, XYZ), `scale` (`[x, y, z]`); `part` (meshes with the same part name share one outline id, so no outline is drawn where they meet); `noShadow` (casts no shadow); `ground` (a ground surface: receives shadows, casts none); `seg` (radial segments of curved helpers, default 64); `delay` (entry delay); `idle` (an idle function for that part).

`kit.palette` holds the illustration ramps `indigo`, `peach`, `pistachio`, `butter` and `lavender` (steps `50` to `900`, e.g. `P.peach[300]`) and the neutrals `biscuit` (`bg`, `card`, `muted`, `mutedFg`, `fg`, `darkBg`, `darkCard`, `darkMuted`, `darkMutedFg`, `darkFg`). Prefer palette colours: the illustration look shades every surface from its base colour.

### Examples

A model module is a single file with no imports that returns a `THREE.Group` built with `kit`; one module can serve several objects through `"params"` (for example a shop with `"params": { "sign": false }`). The small fixtures in `packages/engine/test/fixtures/models/` (`box`, `parts`) show the pattern, including part groups tagged with `entryDelay`. Start a new model by copying a similar module from the workspace.

### Troubleshooting

- `model modules must not import other modules`: remove every `import`; use `kit.THREE` and inline helpers in the module.
- `default export must be a function build(kit, params)`: write `export default function build(kit, params) { ... }`.
- `build(kit, params) must return a THREE.Group`: return the group at the end of `build`.
- `model has no meshes` (warning): `build` returned an empty group; add the parts to it (`kit.collect` or `group.add`).
- `<module>: <message>`: `build` threw; the message is the JavaScript error. `npx zee-tool validate` builds every model in Node and reports the same errors.
- Missing module: the object shows a missing-file placeholder until `<module>` exists next to the object file.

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

## Fitting a style

To model for a specific style (felt, clay, low-poly, pixel, ...), follow the recipe in the `zee-style` skill. The kit has `kit.roundedBox(w, h, d, radius, hex)`, a `bevel` option on `box`/`block` (absolute radius), `seg: 'lowpoly' | 'smooth'` presets for curved parts and `kit.palette('<style>')`, which returns the style's suggested colours (`kit.palette.indigo[600]` still gives the illustration ramps). To adapt a mesh you already have, use the object's `adapt` ops instead of rebuilding it.
