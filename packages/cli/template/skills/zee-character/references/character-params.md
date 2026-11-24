# Character parameters

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

A character object has `mesh: { "kind": "character", "style", "params", "skin", "outfit" }` and `rig: { "kind": "procedural" }`. `skin` and `outfit` are `#rrggbb` colors. Omitted `params` use the defaults below. Values outside the range are rejected.

## Params

| Param | Range | Default | What it changes | Effect from min to max (meters, style stylized) |
| --- | --- | --- | --- | --- |
| `height` | 0 to 1 | `0.5` | Total height from 1.45 m (0) to 1.95 m (1); widths and limb thickness scale with it. | height 1.45 to 1.95; head height 0.322 to 0.433; hip joint height 0.725 to 0.975; shoulder width 0.307 to 0.413; hip width 0.256 to 0.344 |
| `build` | 0 to 1 | `0.5` | Slim to heavy: limb thickness (0.7x to 1.4x), neck thickness and hip width. | hip width 0.26 to 0.34; limb scale 0.7 to 1.4 |
| `genderPresentation` | -1 to 1 | `0` | Continuous body-shape axis, never a switch: negative values widen the shoulders and thin the hips; positive values narrow the shoulders and widen the hips and thighs. | shoulder width 0.4 to 0.32; hip width 0.26 to 0.34 |
| `headScale` | 0 to 1 | `0.5` | Head height, up or down by 25 percent around the style default. | head height 0.283 to 0.472; hip joint height 0.85 to 0.803 |
| `legLength` | 0 to 1 | `0.5` | Where the hip joint sits: 45 percent (0) to 55 percent (1) of the height. | hip joint height 0.765 to 0.914 |
| `shoulderWidth` | 0 to 1 | `0.5` | Distance between the shoulder joints; arms follow. | shoulder width 0.3 to 0.42 |

## Styles

Heads tall is the body height divided by the head height at the default params. It is the main difference between styles.

| Style | Heads tall | Height at defaults (m) | Look |
| --- | --- | --- | --- |
| `stylized` | 4.5 | 1.7 | Big head, thick limbs, large hands and feet, smooth 16-segment shapes, exaggerated animation. |
| `realistic` | 7.5 | 1.7 | Natural proportions and smooth 24-segment shapes. |
| `videogame` | 6 | 1.7 | Low-poly 6-segment shapes with flat shading. |

The character faces +Z, stands on y = 0, and is built in a T-pose. The skin and outfit colors become two materials; `materials` on the object overrides them.
