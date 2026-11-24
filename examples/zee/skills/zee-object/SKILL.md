---
name: zee-object
description: Create or edit Zee Tool object files (*.object.json) and their GLB meshes
---

# zee-object

Author and edit Zee Tool Objects: one `*.object.json` file per object, optionally pointing at a GLB mesh.

## When to use

- The user asks for a new object, shape or model in their Zee Tool workspace.
- The user asks to move, rotate, scale, rename or re-point an existing object.
- A `zee-tool validate` run reports a problem in an object file.

Do not touch the UI or the DOM. Act only through files and the `zee-tool` CLI.

## Workflow

1. Find the workspace: the `zee/` folder in the project (or a parent). If it does not exist, run `npx zee-tool init`.
2. Choose the mesh source: `mesh.kind` is `primitive` (box, sphere, cylinder, plane, torus) or `glb` (a file you place next to the object).
3. Write `zee/objects/<id>.object.json`. `id` is kebab-case (`^[a-z0-9][a-z0-9-]*$`) and equals the file name without `.object.json`.
4. Run `npx zee-tool validate` and fix every problem it prints.
5. Tell the user to look at the new tab in the running app (`npx zee-tool dev`). The app reloads when the file changes.

Full field list: `references/object-schema.md`.

## Rules

- `mesh.src` for a GLB is relative to the object file (`./robot.glb` sits in `zee/objects/`).
- `transform.rotation` is in degrees, not radians.
- Keep `materials`, `rig`, `deformers` and `animations` at their defaults (`[]`, `null`, `[]`, `[]`). They are reserved in this phase.
- Never hand-edit `version`; it is `1` and is managed by migrations.
- Write valid JSON: double quotes, no comments, no trailing commas.
- One object per file. Do not rename an `id` without renaming the file.

## Example: primitive box

`zee/objects/crate.object.json`

```json
{
  "version": 1,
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
  "animations": []
}
```

## Example: GLB reference

`zee/objects/robot.object.json`, with `zee/objects/robot.glb` beside it.

```json
{
  "version": 1,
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
  "animations": []
}
```

## Troubleshooting

`zee-tool validate` prints `<path>: <field>: <message>`.

- `version: Invalid input: expected 1`: set `"version": 1`.
- `id: Invalid string: must match pattern`: use lowercase letters, digits and hyphens, starting with a letter or digit.
- `mesh.kind: Invalid discriminator value`: `kind` must be `"primitive"` or `"glb"`.
- `mesh.primitive: Invalid option`: use box, sphere, cylinder, plane or torus.
- `mesh.size: Too small: expected array to have >=3 items`: give exactly three numbers, `[x, y, z]`.
- `mesh.segments: Too small`: must be an integer of at least 3.
- `rig: Invalid input: expected null, received ...`: leave `rig` as `null`.
- `missing file: <src>`: the GLB is not where `src` points; fix the path relative to the object file or add the file.
- Unexpected JSON token: the file is not valid JSON; check commas and quotes.
