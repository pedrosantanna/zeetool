---
name: zee-character
description: Create Zee Tool characters, a generated humanoid with a procedural rig, from a style, body proportions and skin and outfit colors, ready for the animation loops.
---

# zee-character

A character is an object with `mesh.kind: "character"`. The engine generates a rigged body in a T-pose with the humanoid bones, so loops work at once.

## When to use

- The user wants a person, hero, NPC or mannequin without modeling or importing a GLB.
- The user wants to change the proportions, style or colors of an existing generated character.
- The user wants a crowd or a cast: several characters with different params.

For a character from a GLB, use `zee-rig`. To make it move, use `zee-animate`.

## Workflow

1. Write the file `zee/objects/<id>.object.json`. The app has no button to create characters: it shows the file in Home and the Library as soon as it is saved, and the human fine-tunes it in the Character panel.
2. Set `"mesh": { "kind": "character", "style": "<style>", "params": { ... }, "skin": "#rrggbb", "outfit": "#rrggbb" }` and `"rig": { "kind": "procedural" }`. Both are required together.
3. Add `animations` and `activeAnimation` (see `zee-animate`).
4. Run `npx zee-tool validate` and fix every problem it prints.
5. Look at the object in the app (`npx zee-tool dev`) or render it: `npx zee-tool render <id> --preset hd`.

Params, ranges and styles: `references/character-params.md`.

## Rules

- Do not edit `references/*.md`: they are generated.
- Styles: `stylized` (about 4.5 heads tall, big head and hands), `realistic` (7.5), `videogame` (6, low poly, flat shading).
- Params: `height`, `build`, `headScale`, `legLength`, `shoulderWidth` from 0 to 1; `genderPresentation` from -1 to 1. Omitted params use the defaults (0.5, and 0 for `genderPresentation`).
- `genderPresentation` is a continuous body-shape axis. Do not treat it as a switch: use any value between -1 and 1, and 0 for a neutral body.
- `skin` and `outfit` are `#rrggbb`. They become the two materials of the body. Setting `materials` on the object replaces them: `materials[0]` then covers the whole body.
- The body is 1.45 to 1.95 m tall, faces +Z and stands on y = 0, so objects and instances need no extra offset.
- Do not set `rig` to `null` or a GLB rig on a character.
- Loops are authored for this skeleton; the `stylized` style exaggerates them.
- Unknown keys are rejected. Write valid JSON.

## Example: stylized hero

`examples/zee/objects/hero-stylized.object.json` (abridged):

```json
{
  "version": 3, "id": "hero-stylized", "name": "Hero (stylized)",
  "mesh": { "kind": "character", "style": "stylized",
    "params": { "height": 0.55, "build": 0.45, "genderPresentation": 0, "headScale": 0.6, "legLength": 0.5, "shoulderWidth": 0.55 },
    "skin": "#e8b996", "outfit": "#3b5bdb" },
  "rig": { "kind": "procedural" },
  "animations": [{ "id": "idle", "source": { "kind": "loop", "loop": "idle" }, "speed": 1, "loop": true }],
  "activeAnimation": "idle"
}
```

## Example: low-poly runner

`examples/zee/objects/runner-videogame.object.json` uses `"style": "videogame"`, `genderPresentation` -0.3 and a `run` loop at speed 1.2.

Put both in `examples/zee/scenes/walk-cycle.scene.json` to see them move.

## Troubleshooting

Messages appear as `<file>: <path>: <message>`.

- `character meshes need rig.kind "procedural"`: set `"rig": { "kind": "procedural" }`.
- `Expected #rrggbb`: `skin` or `outfit` is not a 6-digit hex color with a leading `#`.
- A param error such as a number above 1 or below 0: keep params in range (`genderPresentation` -1 to 1).
- `Invalid option` on `style`: use `stylized`, `realistic` or `videogame`.
- The body stands still: no animation is active. Add one and set `activeAnimation`.
- The proportions look wrong for a style: heads-tall differs per style; compare in `references/character-params.md`.
- `Unrecognized key`: a field is misspelled or in the wrong place.

## Fitting a style

To render a character in a style such as `felt`, `lowpoly` or `vinyl`, run `npx zee-tool style <character> --style <id> --adapt` and follow the `zee-style` skill. Adapt ops keep the skin weights; `inflate` is skipped on skinned meshes.
