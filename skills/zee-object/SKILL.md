---
name: zee-object
description: Create or edit Zee Tool object files (*.object.json) and their GLB meshes
---

# zee-object

Author and edit Zee Tool Objects: one `*.object.json` file per object, with a primitive, GLB or procedural mesh and optional shader materials.

## When to use

- The user asks for a new object, shape or model in their Zee Tool workspace.
- The user asks to move, rotate, scale, rename or re-point an existing object.
- A `zee-tool validate` run reports a problem in an object file.

Do not touch the UI or the DOM. Act only through files and the `zee-tool` CLI.

## Workflow

1. Find the workspace: the `zee/` folder in the project (or a parent). If it does not exist, run `npx zee-tool init`.
2. Choose the mesh source: `mesh.kind` is `primitive` (box, sphere, cylinder, plane, torus), `glb` (a file you place next to the object) `procedural` (a tree of boolean, transform and extrude operations) or `model` (a `*.model.js` module built from the modelling kit); see the `zee-mesh` skill for both.
3. Write `zee/objects/<id>.object.json`. `id` is kebab-case (`^[a-z0-9][a-z0-9-]*$`) and equals the file name without `.object.json`.
4. Run `npx zee-tool validate` and fix every problem it prints.
5. Tell the user to look at the new tab in the running app (`npx zee-tool dev`). The app reloads when the file changes.

Full field list: `references/object-schema.md`.

## Rules

- `mesh.src` for a GLB is relative to the object file (`./robot.glb` sits in `zee/objects/`).
- `transform.rotation` is in degrees, not radians.
- `materials` is `[]` (the GLB's own materials, or the default grey PBR) or a list of shader materials. `materials[0]` applies to the whole object; extra entries are ignored. A material is `{ "id", "preset", "params" }` with a preset of `pbr`, `toon`, `pixel`, `matcap`, `clay` or `glass`, or `{ "id", "module", "params" }` with a custom `*.tsl.js` module. See the `zee-shader` skill for params and modules.
- `rig`, `deformers`, `animations` and `activeAnimation` default to `null`, `[]`, `[]` and `null`. A `kind: "character"` mesh needs `rig: { "kind": "procedural" }`; `activeAnimation` must match an `animations[].id`. See the references for the shapes.
- `motion` (optional) plays the entry and idle of code-modeled objects: `{ "entry": true, "idle": true }`; absent plays neither (see the `zee-mesh` skill).
- `version` is `3`. Version 1 and 2 files still load and are saved as version 3; never hand-edit `version`.
- Unknown keys are rejected, so a typo like `colour` fails validation.
- Write valid JSON: double quotes, no comments, no trailing commas.
- One object per file. Do not rename an `id` without renaming the file.

## Example: primitive box

`zee/objects/crate.object.json`

```json
{
  "version": 3,
  "id": "crate",
  "name": "Crate",
  "mesh": { "kind": "primitive", "primitive": "box", "size": [1, 1, 1] },
  "transform": {
    "position": [0, 0.5, 0],
    "rotation": [0, 45, 0],
    "scale": [1, 1, 1]
  },
  "materials": [],
  "rig": null,
  "deformers": [],
  "animations": [],
  "activeAnimation": null
}
```

## Example: GLB reference

`zee/objects/robot.object.json`, with `zee/objects/robot.glb` beside it.

```json
{
  "version": 3,
  "id": "robot",
  "name": "Robot",
  "mesh": { "kind": "glb", "src": "./robot.glb" },
  "transform": {
    "position": [0, 0, 0],
    "rotation": [0, 0, 0],
    "scale": [1, 1, 1]
  },
  "materials": [],
  "rig": null,
  "deformers": [],
  "animations": [],
  "activeAnimation": null
}
```

## Troubleshooting

`zee-tool validate` prints `<path>: <field>: <message>`.

- `version: Unsupported version ...; expected 1, 2 or 3`: set `"version": 3`.
- `Unrecognized key`: remove or fix the misspelled key.
- `id: Invalid string: must match pattern`: use lowercase letters, digits and hyphens, starting with a letter or digit.
- `mesh.kind: Invalid discriminator value`: `kind` must be `"primitive"`, `"glb"`, `"procedural"`, `"character"` or `"model"`.
- `mesh.root: mesh op tree is N levels deep`: a procedural tree is limited to 16 levels and 64 nodes.
- `mesh.primitive: Invalid option`: use box, sphere, cylinder, plane or torus.
- `mesh.size: Too small: expected array to have >=3 items`: give exactly three numbers, `[x, y, z]`.
- `mesh.segments: Too small`: must be an integer of at least 3.
- `rig: character meshes need rig.kind "procedural"`: set `"rig": { "kind": "procedural" }`.
- `activeAnimation: ... does not match any animations[].id`: use an existing animation id or `null`.
- `missing file: <src>`: the GLB is not where `src` points; fix the path relative to the object file or add the file.
- Unexpected JSON token: the file is not valid JSON; check commas and quotes.
