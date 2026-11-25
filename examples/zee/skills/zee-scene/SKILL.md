---
name: zee-scene
description: Compose Zee Tool scenes (*.scene.json) from objects, with camera, lighting, environment, post effects and keyframed animation, then render stills or videos.
---

# zee-scene

A scene places object instances in one 3D space with a camera, lights, an environment, post effects and a timeline of keyframe tracks. One `*.scene.json` file per scene.

## When to use

- The user wants several objects together, a product shot, a turntable or any camera or object motion.
- The user wants a still image or a video or GIF of a composed view.
- A `zee-tool validate` run reports a problem in a scene file.

To change one object's shape, material or own animation, use `zee-object`, `zee-mesh` or `zee-shader`.

## Workflow

1. Create `zee/scenes/<id>.scene.json`. `id` is kebab-case and equals the file name without `.scene.json`. `"version": 1`.
2. Add `instances`: `{ "id", "object": "../objects/<objectId>.object.json", "transform" }`. The object path is relative to the scene file. Instance ids are kebab-case and unique.
3. Set `camera`, `lighting` (preset, intensity, rotation), `environment` and `post.effects`. Presets and tables: `references/lighting-and-video.md`.
4. Add `timeline.tracks` for motion: `{ "target", "keys": [{ "t", "value", "ease" }] }`.
5. Run `npx zee-tool validate` and fix every problem it prints.
6. Look at the scene tab in the running app (`npx zee-tool dev`) or render it (see below).

Every field: `references/scene-schema.md`.

## Rendering

```bash
npx zee-tool render <scene-id|path> --preset <image-or-video-preset-id> [--time <seconds>] [--out <file>] [--browser chromium|chrome]
```

- An image preset renders one frame; `--time` picks the moment (default 0).
- A video preset (`reel`, `hd-30`, `gif-wide`, ...) renders the whole timeline to `zee/renders/<sceneId>-<presetId>.<mp4|webm|gif>`.
- The app has the same features: scene tabs with a move/rotate/scale gizmo (W/E/R), a timeline panel with Key buttons, and a Render dialog with Image, Video and GIF modes.

## Rules

- Do not edit `references/*.md`: they are generated.
- `lighting.preset`: `studio`, `softbox`, `rim`, `flat`, `dramatic`, `outdoor`, `none`. `environment.kind`: `studio`, `sky`, `hdri` (needs `hdri`, a path relative to the scene), `none`. `background`: `environment`, `color` or `transparent`.
- Post effects, in order: `bloom`, `vignette`, `colorGrade`, `pixelate`, `grain`. Each has its own required fields (see the schema).
- Rotations are degrees, XYZ. Transform fields you omit use defaults (position 0, rotation 0, scale 1).
- Track targets: `instance:<id>.position|rotation|scale`, `camera.position|target|fov`, `lighting.rotation|intensity`, `environment.intensity`.
- Vector targets (position, rotation, scale, `camera.target`) take `[x, y, z]`. Every other target takes a number.
- Key times are in seconds, from 0 to `timeline.duration`. Keys are sorted on evaluation.
- Between two keys, the left key's `ease` applies: `linear`, `ease-in`, `ease-out`, `ease-in-out` or `step`. Before the first key and after the last, the value is held.
- With `loop: true` time wraps: `t = duration` equals `t = 0`. For a seamless loop, make the last key's value equal the first (or a full turn, such as `[0, 360, 0]`).
- `fps` is 24, 30 or 60. `duration` is 0.1 to 600.
- `materials` on an instance overrides the object's own; omit it normally.
- Unknown keys are rejected. Write valid JSON.

## Example: static product shot

`examples/zee/scenes/product-shot.scene.json` (abridged): one cube, softbox light, sky environment, and a slow camera dolly.

```json
{
  "version": 1, "id": "product-shot", "name": "Product shot",
  "instances": [{ "id": "cube", "object": "../objects/sample-cube.object.json", "transform": { "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": [1, 1, 1] }, "visible": true }],
  "camera": { "projection": "perspective", "fov": 35, "position": [3, 2, 4], "target": [0, 0.5, 0] },
  "lighting": { "preset": "softbox", "intensity": 1.2, "rotation": 0 },
  "environment": { "kind": "sky", "intensity": 1, "background": "environment", "color": "#1e1e1e", "blur": 0.3 },
  "timeline": { "duration": 4, "fps": 30, "loop": false, "tracks": [
    { "target": "camera.position", "keys": [
      { "t": 0, "value": [3, 2, 4], "ease": "ease-in-out" },
      { "t": 4, "value": [2, 1.6, 2.8], "ease": "linear" } ] } ] }
}
```

For a still: `npx zee-tool render product-shot --preset hd`. For a clip: `--preset hd-30`.

## Example: looping turntable

`examples/zee/scenes/showcase.scene.json` spins three objects with one track each over 4 s. Add `bloom` and `vignette` under `post.effects` for polish.

```json
"timeline": {
  "duration": 4, "fps": 30, "loop": true,
  "tracks": [
    { "target": "instance:torus.rotation", "keys": [
      { "t": 0, "value": [0, 0, 0], "ease": "linear" },
      { "t": 4, "value": [0, 360, 0], "ease": "linear" } ] }
  ]
}
```

Render: `npx zee-tool render showcase --preset gif-square` writes `zee/renders/showcase-gif-square.gif`.

## Troubleshooting

Messages appear as `<file>: <path>: <message>`.

- `Duplicate instance id "<id>"`: two instances share an id. Rename one.
- `Invalid track target`: the target does not match the list in Rules. Check the spelling, for example `instance:torus.rotation`, and that the property is allowed.
- `Key time <t> is past the timeline duration <d>`: lower the key's `t` or raise `timeline.duration`.
- `Track "<target>" needs a [x, y, z] vector value` or `... needs a number value`: the key's `value` has the wrong type for that target (`camera.fov` is a number, `camera.position` a vector).
- `missing object: <path>`: the instance `object` path does not point to an existing file. It is relative to the scene file, normally `../objects/<id>.object.json`.
- `environment.hdri is required when kind is "hdri"`: add `hdri` or change `kind`.
- `Unrecognized key`: a field is misspelled or in the wrong place.
- The object looks wrong, not the scene: fix it in the object file.

### Render command (`npx zee-tool render`)

These are the exact texts the CLI prints. Exit code 2 means a problem with your input, 1 means the render itself failed.

- `No scene "<target>" in the workspace` (with `--scene`; without it, `No object "<target>" in the workspace`): the id or path matches nothing. Use the scene id or its path relative to the workspace root or the current directory.
- `<path>: <error>`: the target file has schema errors. Run `npx zee-tool validate` and fix them first.
- `Unknown preset "<id>". Valid presets: ...; video (scenes only): ...`: pick an id from the list the message prints.
- `Missing --preset. Valid presets: ...`: add `--preset <id>`.
- `Video presets need a scene; "<id>" is an object`: video presets render a scene timeline. Render a scene instead.
- `--time needs a scene; "<id>" is an object` and `--time only applies to image presets`: `--time` is for still images of scenes. Drop it for videos.
- `Invalid --time "<x>": expected seconds >= 0`: pass a number of seconds, zero or more.
- `Unknown camera "<name>". Valid cameras: ...` and `Unknown browser "<name>". Valid browsers: chromium, chrome`: use one of the listed names.
- `warning: <instance id>: <error>` on stderr, for example `warning: ghost: Missing object: objects/ghost.object.json`: that instance failed to load and is missing from the output, but the image or video was still written and the exit code is 0. Fix the instance's `object` path or the object file and render again.
- `Chromium not found. Run \`npx playwright install chromium\` or set ZEE_CHROMIUM_PATH.`: install the browser, or point `ZEE_CHROMIUM_PATH` at one.
- `This browser cannot encode H.264; use a WebM preset or Google Chrome` (after `Retrying with Google Chrome for H.264`): the bundled Chromium has no H.264 encoder and Chrome was not found. Install Google Chrome, use `--browser chrome`, or choose a WebM or GIF preset.
- `Render did not finish`: the page did not produce a result within 60 seconds (still) or 30 minutes (video). Try `--software` and check the scene with `npx zee-tool validate`.

## Fitting a style

`npx zee-tool style <scene> --style <id>` sets the scene's `look.style` and the style's recommended camera (see the `zee-style` skill, which also covers adapting the instanced objects). `look.explode` spreads the instances along an axis for an exploded view.
