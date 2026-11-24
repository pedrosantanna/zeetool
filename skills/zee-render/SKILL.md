---
name: zee-render
description: Render a Zee Tool object to an image file (PNG, WebP or JPG) with a named preset, from the CLI or the app's Render dialog.
---

# zee-render

Turn an object into a finished image: a social post, a wallpaper, an app icon or a sticker. Rendering is headless and writes into the workspace.

## When to use

- The user asks for an image, picture, icon, sticker or social post of an object.
- The user wants to see an object from a given side.
- The user wants a transparent background (icon or sticker).

## Workflow

1. Check the object: `npx zee-tool validate`.
2. Pick a preset from `references/render-presets.md` (id, size, format, transparency). When the user does not say, use `hd` for a screen image, `instagram-post` for social, `app-icon` for a transparent icon, `sticker` for a small transparent WebP.
3. Run:

   ```bash
   npx zee-tool render <id|path> --preset <id> [--out <file>] [--camera front|back|left|right|top|bottom|iso] [--software]
   ```

   `<id|path>` is an object id (`crate`) or a path to an `*.object.json` file.
4. The default output is `zee/renders/<objectId>-<presetId>.<ext>`, where `<ext>` is the preset's format. Check that the file exists.
5. Tell the user where the file is. If the result looks wrong, change the object (position, scale, material) and render again.

The app has a Render dialog with the same presets, for the human to tweak and export.

## Rules

- Use only the options listed above: `--preset` (required), `--out`, `--camera`, `--software`. Do not invent others.
- `--camera` picks the viewpoint: `front`, `back`, `left`, `right`, `top`, `bottom` or `iso` (three-quarter view).
- `--out <file>` overrides the output path. Keep the file extension equal to the preset's format.
- Rendering needs Chromium. Install it once with `npx playwright install chromium`, or point `ZEE_CHROMIUM_PATH` at an existing Chromium or Chrome binary.
- `--software` forces software rendering. Use it only when the default render fails because no GPU is available. It is slower.
- The preset decides size, format, transparency and quality. Do not edit `references/render-presets.md`: it is generated.
- Presets with `transparent: yes` keep the background empty (alpha). Others render on the stage background.
- Supersampling draws at a larger size and scales down for clean edges. When the larger size would pass 8192 px, a lower factor is used automatically (the table shows it as effective supersample).
- Render one preset at a time and check the result before rendering more.
- Do not commit or delete files in `zee/renders/` unless the user asks.

## Example: Instagram post

```bash
npx zee-tool render crate --preset instagram-post
# writes zee/renders/crate-instagram-post.png (1080x1080)
```

For another side, add a camera: `npx zee-tool render crate --preset instagram-post --camera iso`.

## Example: transparent sticker

```bash
npx zee-tool render zee/objects/robot.object.json --preset sticker --camera front --out zee/renders/robot-sticker.webp
# writes zee/renders/robot-sticker.webp (512x512, transparent)
```

## Troubleshooting

The CLI prints these texts and exits non-zero (exit code 2 for usage errors, 1 for the rest):

- `Chromium not found. Run \`npx playwright install chromium\` or set ZEE_CHROMIUM_PATH.`: do what it says, then run the command again.
- `Missing <id|path>. Usage: zee-tool render <id|path> --preset <id>`: pass an object id or a path as the first argument.
- `Missing --preset. Valid presets: <list>`: add `--preset <id>` with an id from the list (same as `references/render-presets.md`).
- `Unknown preset "<id>". Valid presets: <list>`: copy the id exactly from the list (for example `appstore-6.9`, with the dot).
- `Unknown camera "<name>". Valid cameras: front, back, left, right, top, bottom, iso`: use one of those names.
- `No object "<target>" in the workspace`: the id is the file name without `.object.json`. Look in `zee/objects/`, or pass the file path.
- `<path>: <message>`: the object file has a problem (for example a JSON or schema error). Run `npx zee-tool validate`, fix it and render again.
- `Render did not finish`, or a message from the page (such as a WebGL or GPU failure): run again with `--software`. If it still fails, check that the object looks right in `npx zee-tool dev`.
- Rendering waits at most 60 seconds for the page; a timeout error means the render hung. Try `--software`.
- The image is empty or the object is cut off: check the object's `transform` and mesh size, then try `--camera iso`.
- The background is not transparent: the preset must say `transparent: yes` in the table, and the format must be PNG or WebP (JPG cannot be transparent).
- A material renders default grey: the material failed (`Shader module failed: ...` or `Material failed: ...` in the app). See the `zee-shader` skill.
