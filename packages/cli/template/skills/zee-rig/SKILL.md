---
name: zee-rig
description: Rig Zee Tool objects with a humanoid skeleton, either generated for a character or taken from a GLB with an automatic or hand-written bone map.
---

# zee-rig

A rig tells Zee Tool which bones of an object are the humanoid bones (`hips`, `leftUpperArm`, ...). Procedural loops and GLB clips drive those bones. The `rig` field of the object file holds it.

## When to use

- The user imports a GLB character and wants it to walk, wave or play its clips.
- Bone detection fails or maps the wrong bones, and the map must be written by hand.
- The user asks what bones the rig needs, or why an animation does nothing.

For a generated body, use `zee-character` (it sets the rig for you). To play loops and clips, use `zee-animate`.

## Workflow

1. Open `zee/objects/<id>.object.json` (see `zee-object`). The mesh must be a GLB with a skeleton: `"mesh": { "kind": "glb", "src": "./hero.glb" }`.
2. Set `"rig": { "kind": "glb", "humanoid": "auto" }`. The engine detects the bones from their names.
3. Run `npx zee-tool validate`. In the app (`npx zee-tool dev`), open the object and check the rig section: it lists the mapped bones and every problem.
4. If a bone is missing or wrong, replace `"auto"` with a map from VRM bone name to the GLB bone name: `"humanoid": { "hips": "Pelvis", "head": "Head_01", ... }`. Map only the bones that need it; list all the required ones.
5. Add animations (see `zee-animate`) and look at the result.

The bones, their parents and which are required: `references/humanoid-bones.md`.

## Rules

- Do not edit `references/*.md`: they are generated.
- `rig` is one of `null` (no skeleton), `{ "kind": "procedural" }` (character meshes only) or `{ "kind": "glb", "humanoid": "auto" | { ... } }`.
- A rig is usable when all required bones are mapped: `hips`, `spine`, `head`, both arms (upper, lower, hand) and both legs (upper, lower, foot). Shoulders, chest, upperChest, neck and toes are optional.
- Bone names in a hand-written map must exist in the GLB exactly as spelled. Keys are VRM names, values are GLB names.
- Procedural loops are retargeted by name and in local space: they assume the rig faces +Z and rests in a T-pose. A rig in an A-pose, or one with rotated rest bones, can show tilted limbs. Prefer GLB clips (`source.kind: "glb"`) for those.
- Loops need a bone map. With no bones mapped, loop animations are skipped and clips from the GLB still play.
- Unknown keys are rejected. Write valid JSON.

## Example: GLB with automatic detection

```json
{
  "version": 3, "id": "knight", "name": "Knight",
  "mesh": { "kind": "glb", "src": "./knight.glb" },
  "transform": { "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1] },
  "materials": [],
  "rig": { "kind": "glb", "humanoid": "auto" },
  "deformers": [],
  "animations": [{ "id": "walk", "source": { "kind": "loop", "loop": "walk" }, "speed": 1, "loop": true }],
  "activeAnimation": "walk"
}
```

## Example: hand-written map

```json
"rig": { "kind": "glb", "humanoid": {
  "hips": "Pelvis", "spine": "Spine_A", "head": "Head",
  "leftUpperArm": "Arm_L", "leftLowerArm": "Forearm_L", "leftHand": "Hand_L",
  "rightUpperArm": "Arm_R", "rightLowerArm": "Forearm_R", "rightHand": "Hand_R",
  "leftUpperLeg": "Thigh_L", "leftLowerLeg": "Shin_L", "leftFoot": "Foot_L",
  "rightUpperLeg": "Thigh_R", "rightLowerLeg": "Shin_R", "rightFoot": "Foot_R"
} }
```

## Troubleshooting

Messages appear as `<file>: <path>: <message>` or in the rig section of the app.

- `No humanoid bone map: <n> bones, none matched`: no bone name was recognized, or the GLB has no skeleton. Check that the GLB is rigged, then write the map by hand.
- `Missing required humanoid bones: <list>`: map the listed bones by hand, keeping the bones `"auto"` found (copy them into the map).
- `Humanoid map: bone "<name>" for <bone> not found`: the value is not a bone name in the GLB. Check the spelling and case.
- `character meshes need rig.kind "procedural"`: a character mesh has another rig. Set `"rig": { "kind": "procedural" }`.
- `Procedural rig has no humanoid bones`: `rig.kind` is `procedural` on a mesh that is not a generated character. Use a GLB rig instead.
- The model plays but limbs are twisted: the GLB rest pose is not a T-pose. Use its own clips.
- `Unrecognized key`: a field is misspelled or in the wrong place.
