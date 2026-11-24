# Humanoid bones

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

Zee Tool uses the 22 VRM 1.0 humanoid bone names below. Parents are listed root-first (`hips` is the root). A rig is usable when every required bone is mapped; the others are optional.

| Bone | Parent | Required |
| --- | --- | --- |
| `hips` | none (root) | yes |
| `spine` | `hips` | yes |
| `chest` | `spine` | no |
| `upperChest` | `chest` | no |
| `neck` | `upperChest` | no |
| `head` | `neck` | yes |
| `leftShoulder` | `upperChest` | no |
| `leftUpperArm` | `leftShoulder` | yes |
| `leftLowerArm` | `leftUpperArm` | yes |
| `leftHand` | `leftLowerArm` | yes |
| `rightShoulder` | `upperChest` | no |
| `rightUpperArm` | `rightShoulder` | yes |
| `rightLowerArm` | `rightUpperArm` | yes |
| `rightHand` | `rightLowerArm` | yes |
| `leftUpperLeg` | `hips` | yes |
| `leftLowerLeg` | `leftUpperLeg` | yes |
| `leftFoot` | `leftLowerLeg` | yes |
| `leftToes` | `leftFoot` | no |
| `rightUpperLeg` | `hips` | yes |
| `rightLowerLeg` | `rightUpperLeg` | yes |
| `rightFoot` | `rightLowerLeg` | yes |
| `rightToes` | `rightFoot` | no |

## Bone detection (`humanoid: "auto"`)

- Names are parsed into a side and a core name. Namespaces (`mixamorig:`), `DEF-` and VRoid `J_Bip_C_` / `J_Bip_L_` / `J_Bip_R_` prefixes are stripped. The side comes from a prefix or suffix: `LeftArm`, `upper_arm.L`, `UpperArmL`, `leg_left`.
- Case, dots, dashes and underscores are ignored. Common aliases map to VRM names: `Pelvis` to `hips`, `Arm` to `UpperArm`, `Forearm` to `LowerArm`, `Thigh` to `UpperLeg`, `Shin` or `Calf` to `LowerLeg`, `Clavicle` to `Shoulder`, `Wrist` to `Hand`, `Ankle` to `Foot`, `Ball` or `Toe` to `Toes`.
- Spine ordinals map root-first: `Spine` or `Spine0` is `spine`, `Spine1` is `chest`, `Spine2` is `upperChest`; higher ordinals are ignored. A rig with `Spine1` but no `Spine` leaves `spine` unmapped.
- When several source bones match one target: the exact name beats an alias, then the shorter name wins, then the earlier bone in the file.
- Sided bones need a side; central bones (hips, spine, chest, upperChest, neck, head) must have none.

## Problem texts

- `No humanoid bone map: <n> bones, none matched`: no bone name was recognized. Write the map by hand in `rig.humanoid`.
- `Missing required humanoid bones: <list>`: the listed required bones were not found. Map them by hand.
- `Humanoid map: bone "<name>" for <bone> not found`: a hand-written map names a bone that is not in the GLB.
