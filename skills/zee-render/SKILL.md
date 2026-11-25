---
name: zee-render
description: Render a Zee Tool object or scene to an image file (PNG, WebP or JPG), a video (MP4, WebM) or a GIF with a named preset, from the CLI or the app; videos can turn the camera around the object (turntable).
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

- Use only the options listed in this skill: `--preset` (required), `--out`, `--camera`, `--software`, `--time`, and for videos the export-mode flags below. Do not invent others.
- `--camera` picks the viewpoint: `front`, `back`, `left`, `right`, `top`, `bottom` or `iso` (three-quarter view).
- `--out <file>` overrides the output path. Keep the file extension equal to the preset's format.
- Rendering needs Chromium. Install it once with `npx playwright install chromium`, or point `ZEE_CHROMIUM_PATH` at an existing Chromium or Chrome binary.
- `--software` forces software rendering. Use it only when the default render fails because no GPU is available. It is slower.
- The preset decides size, format, transparency and quality. Do not edit `references/render-presets.md`: it is generated.
- Presets with `transparent: yes` keep the background empty (alpha). Others render on the stage background.
- Supersampling draws at a larger size and scales down for clean edges. When the larger size would pass 8192 px, a lower factor is used automatically (the table shows it as effective supersample).
- Render one preset at a time and check the result before rendering more.
- Do not commit or delete files in `zee/renders/` unless the user asks.

## Videos and GIFs

Video presets (`hd-30`, `hd-60`, `square-video`, `reel`, `webm-hd`, ...) and GIF presets (`gif-square`, `gif-wide`) render an object or a scene frame by frame. A scene plays its timeline; an object plays its entry and idle motion (`motion` in the object file) and its active animation. Export-mode flags change the preset:

| Flag | Values | Default |
|---|---|---|
| `--duration` | `3`, `5`, `10` seconds | the scene timeline; 5 s for an object |
| `--orbit` | `static`, `turntable` (the camera goes once around the object, 360°, so the video loops) | `static` |
| `--fps` | `30`, `60` | the preset's |
| `--quality` | `normal`, `high`, `max` (supersample 1, 2, 4) | `normal` |
| `--proportion` | `1:1`, `4:5`, `9:16`, `16:9` (short side 1080 px, GIF 480 px) | the preset's size |
| `--transparent` | no background; WebM and GIF only (MP4 cannot be transparent) | off |

```bash
npx zee-tool render box --preset gif-square --duration 3 --orbit turntable --proportion 1:1
# writes zee/renders/box-gif-square.gif
```

For a still of an object mid-motion, `--time <seconds>` poses its entry/idle at that time (an image otherwise shows the settled pose).

## Styles

A render shows the object or scene as the app does, including its `look.style` (see `zee-style`): the style's materials, lights, ground shadow, background and post passes are part of the image. There is no `--style` flag: to try another style, change `look.style` (`npx zee-tool style <id|path> --style <style>` writes it), then render again. Flags that matter for a styled render:

- `--preset <id>`: its size, format and supersample decide edge quality; post passes and outlines are drawn at that size. Use `hd` or `instagram-post` to judge a style. A style with no runtime yet renders as `source` and prints a warning.
- `--time <seconds>` (images only): poses the object's entry/idle motion at that time. Animated styles (`ocean`, `hologram`) are a function of time, so the same `--time` always gives the same image. Without it the image shows time 0.
- `--camera`: the viewpoint for an object. A scene renders from its own camera, which `zee-tool style` sets to the style's recommended one.
- Transparent presets (`sticker`, `app-icon`, `--transparent` for WebM and GIF) keep the area around the content transparent in every style, even when the look sets a background colour.
- `--quality normal|high|max` and `--duration`, `--fps`, `--orbit` (videos and GIFs): quality raises the supersample, which also raises the cost of post-heavy styles (`felt`, `vinyl`, `clay` render longest). Try `normal` first.
- `--software`: only when no GPU is available; styles with many passes get much slower.

Determinism: video and GIF frame `i` is rendered at time `i / fps`, never from the wall clock, so an animated style gives identical frames on every run and loops cleanly with `--orbit turntable`. Skinned meshes are re-posed for each frame.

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
- The render looks unstyled or `Style "<id>" has no runtime yet` is printed: the style falls back to `source`. Check `look.style` against `zee-style`'s `references/styles.md`.
