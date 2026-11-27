---
name: zee-animate
description: Animate Zee Tool objects with procedural humanoid loops, GLB clips or whole-object motion presets, bend, twist, taper or lattice the mesh with deformers, and play animations in scenes.
---

# zee-animate

An object lists its `animations`; one is `activeAnimation`. A scene instance can pick its own animation, with an offset and a speed. `deformers` reshape the mesh itself.

## When to use

- The user wants a character to idle, walk, run, jump, wave or dance, or to play a clip from a GLB.
- The user wants to bend, twist, taper or warp a mesh (a curved pipe, a twisted column).
- Two instances of one object must play different animations, or the same one out of step.

To build the skeleton first, use `zee-rig` or `zee-character`. For camera and object keyframes, use `zee-scene`.

## Workflow

1. Open `zee/objects/<id>.object.json`. Loops and character animations need a rig (`zee-rig`); GLB clips need the GLB; motion presets (below) work on any object.
2. Add entries to `animations`: `{ "id": "walk", "source": { "kind": "loop", "loop": "walk" }, "speed": 1, "loop": true }`. For a GLB clip: `"source": { "kind": "glb", "clip": "<clip name>" }`.
3. Set `activeAnimation` to one of the ids (or `null` for none).
4. For shape changes, add `deformers` (see below). They apply in array order.
5. In a scene, set `animation` on an instance: `{ "id": "walk", "offset": 0.3, "speed": 1.2 }`. `null` stops it.
6. Run `npx zee-tool validate`, then look at the result in the app (`npx zee-tool dev`): the Animation and Deformer sections of the object panel edit the same fields.

Loop ids, durations and every deformer field: `references/loops-and-deformers.md`.

## Motion presets

A motion moves the whole object, so it works on any object: primitive, GLB, procedural or character, with or without a rig. Use it for a spinning product, a floating logo or a bouncing prop.

`{ "id": "spin", "source": { "kind": "motion", "motion": "spin" }, "speed": 1, "loop": true }`

| Motion | What it does | Loop at speed 1 |
| --- | --- | --- |
| `spin` | full turn about Y | 4 s |
| `float` | up and down, 0.08 m each way | 3 s |
| `bounce` | squash-and-stretch hop, 0.25 m high | 1 s |
| `sway` | rocks 8 degrees each way about Z | 2.5 s |
| `pulse` | uniform scale 1 to 1.06 | 1.5 s |

Motions are offsets on top of the object's own `transform`, and they export in GLB files. Only one animation is active at a time: a character can walk or spin, not both. Scene instances reference a motion like any animation id.

## Rules

- Do not edit `references/*.md`: they are generated.
- Loop ids: `idle`, `walk`, `run`, `jump`, `wave`, `dance`. They repeat seamlessly. In the app and in renders an animation plays at `(sceneTime - offset) * speed`.
- Animation ids are kebab-case and unique inside the object. `speed` is 0.1 to 4 in the object and in the scene instance; both multiply.
- `loop: false` plays once and holds the last pose.
- An instance `animation` overrides the object's `activeAnimation`. Its `id` must be one of the object's animation ids.
- Deformers move existing vertices only. A box has 8 vertices and will not twist smoothly: use a mesh with rings of vertices along the axis (a cylinder, a sphere, a procedural stack of boxes).
- `bend` needs `axis`, `angle` (degrees), `center`, `extent` (> 0). `twist`: `axis`, `angle`, `extent`. `taper`: `axis`, `amount` (-1 to 1), `extent`. `lattice`: `resolution` `[x, y, z]` (integers 2 to 6) and exactly x*y*z `offsets`.
- Twist and taper start at coordinate 0 on the axis and reach full strength at `extent`. Bend starts at `center`.
- Deformers do not move the skeleton: use them on props and procedural shapes, and small ones on characters.
- Unknown keys are rejected. Write valid JSON.

## Example: character with three animations

```json
"animations": [
  { "id": "idle", "source": { "kind": "loop", "loop": "idle" }, "speed": 1, "loop": true },
  { "id": "walk", "source": { "kind": "loop", "loop": "walk" }, "speed": 1, "loop": true },
  { "id": "wave", "source": { "kind": "loop", "loop": "wave" }, "speed": 1, "loop": true }
],
"activeAnimation": "idle"
```

This is the full pattern: a character object with two loop animations and `activeAnimation` set.

## Example: spinning gem

A gem with one loop animation that spins it:

```json
"animations": [
  { "id": "spin", "source": { "kind": "motion", "motion": "spin" }, "speed": 1, "loop": true }
],
"activeAnimation": "spin"
```

## Example: two instances, out of step

A scene that plays the same loop on two character instances with different offsets: the hero walks and the runner runs, 0.3 s later.

```json
{ "id": "runner", "object": "../objects/runner-videogame.object.json",
  "transform": { "position": [0.8, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1] },
  "visible": true, "animation": { "id": "run", "offset": 0.3, "speed": 1 } }
```

## Example: twisted, tapered column

A column with a taper and a twist deformer:

```json
"deformers": [
  { "kind": "twist", "axis": "y", "angle": 120, "extent": 2 },
  { "kind": "taper", "axis": "y", "amount": -0.3, "extent": 2 }
]
```

## Troubleshooting

Messages appear as `<file>: <path>: <message>`.

- `Duplicate animation id "<id>"`: rename one of the two.
- `activeAnimation "<id>" does not match any animations[].id`: use an existing id or `null`.
- `lattice offsets must have <n> entries (<x>x<y>x<z>), got <m>`: write exactly x*y*z offsets, x varying fastest.
- `Animation "<id>": GLB clip "<name>" not found`: the clip name is not in the GLB. Check the spelling.
- `No humanoid bone map: ...`: the loops are skipped. Fix the rig (`zee-rig`).
- The character does not move: the object has no rig, the animation id is not `activeAnimation`, or the instance `animation` is `null`.
- A deformer has no visible effect: the mesh has too few vertices along `axis`, or `extent` is far from the mesh size.
- `Unrecognized key`: a field is misspelled or in the wrong place.
