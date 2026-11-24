# Loops and deformers

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

## Procedural loops

Use a loop id in `animations[].source` as `{ "kind": "loop", "loop": "<id>" }`. Loops are authored against the humanoid bone names, so they work on generated characters and on GLB rigs with a bone map. Each loop returns exactly to its first pose at the end of its duration, so it repeats without a jump. `speed` divides the duration.

| Loop | Duration (s) | What it does |
| --- | --- | --- |
| `idle` | 3 | Standing breath and weight shift; arms relaxed. |
| `walk` | 1.1 | Walk cycle with opposite arm and leg swing and a small hip bob. |
| `run` | 0.7 | Run cycle with a faster, wider swing, bent elbows and a forward torso lean. |
| `jump` | 1.2 | One jump: crouch, take-off, air time with arms up, landing. |
| `wave` | 2 | Right arm raised and waving three times while standing. |
| `dance` | 2 | Rhythmic hip sway with bounce and alternating arm pumps. |

`style: "stylized"` characters exaggerate every motion by 30 percent.

## Deformers

Deformers are the `deformers` array of an object file. They reshape the mesh in array order, before any animation. Angles are in degrees. `axis` is `x`, `y` or `z` of the mesh before the object transform.

`bend`: Bends the part of the mesh from `center` to `center + extent` along `axis` through `angle` degrees; the mesh beyond that continues straight along the bend tangent.

## Deformer (kind `bend`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "bend" | yes |  | Bends the mesh around an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the bend runs along. |
| `angle` | number | yes |  | Bend angle in degrees. |
| `center` | number | yes |  | Position along the axis where the bend is centered. |
| `extent` | number | yes |  | Length along the axis over which the bend applies. |

`twist`: Rotates each slice around `axis` by `angle` times its position along the axis divided by `extent` (clamped 0 to 1), so the twist grows from 0 at the origin to the full angle at `extent`.

## Deformer (kind `twist`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "twist" | yes |  | Twists the mesh around an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the twist runs along. |
| `angle` | number | yes |  | Total twist angle in degrees across the extent. |
| `extent` | number | yes |  | Length along the axis over which the twist applies. |

`taper`: Scales the two other axes by `1 + amount * t`, where `t` runs from 0 to 1 over `extent` along `axis`. A negative amount narrows the mesh toward the far end.

## Deformer (kind `taper`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "taper" | yes |  | Scales the cross-section along an axis. |
| `axis` | "x" \| "y" \| "z" | yes |  | Axis the taper runs along. |
| `amount` | number | yes |  | Taper amount, -1 to 1. (min -1) |
| `extent` | number | yes |  | Length along the axis over which the taper applies. |

`lattice`: Free-form deformation: a grid of `resolution` points over the mesh bounding box, each moved by its `[x, y, z]` offset in `offsets` (x varies fastest, then y, then z); the mesh follows by trilinear interpolation.

## Deformer (kind `lattice`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `kind` | "lattice" | yes |  | Free-form lattice deformation. |
| `resolution` | [integer, integer, integer] | yes |  | Lattice points per axis [x, y, z], each an integer from 2 to 6. |
| `offsets` | [number, number, number][] | yes |  | One [x, y, z] offset per lattice point; length is the product of the resolution. |
