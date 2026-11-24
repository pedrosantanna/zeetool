---
name: zee-export
description: Export a Zee Tool object or scene to GLB, glTF, OBJ, STL, PLY or USDZ with the CLI, optimize it for the web, and convert to FBX through Blender when needed.
---

# zee-export

Turn an object (or a whole scene) into a 3D file for a game engine, a web viewer, a 3D printer or another tool. Export is headless and writes into the workspace.

## When to use

- The user asks for a 3D file: GLB for the web or an engine, USDZ for Apple AR, STL for printing, OBJ or PLY for geometry only.
- The user wants a smaller GLB for the web.
- The user needs FBX (see the recipe below).

For images and videos use `zee-render`.

## Workflow

1. Check the object: `npx zee-tool validate`.
2. Pick a format from `references/formats.md`. When the user does not say, use `glb`. Use a format with `Animation and skinning: yes` when the object is rigged or animated.
3. Run:

   ```bash
   npx zee-tool export <id|path> --format glb --optimize web [--out <file>] [--scene] [--software]
   ```

   `<id|path>` is an object id or a path to a `*.object.json` (or `*.scene.json`) file. `--scene` looks the target up as a scene only.
4. The default output is `zee/exports/<id>.<ext>`. Check that the file exists and tell the user where it is.
5. Read the printed warnings (below) and pass them on. The file is written even when there are warnings.

The app has the same features in its Export dialog (format and optimize level).

## Optimize levels

`--optimize none|web|max` (default `none`) applies to `glb` and `gltf`:

- `none`: no changes to geometry or textures.
- `web`: prune, dedup, weld and quantize. Use this for web delivery.
- `max`: `web` plus meshopt compression and textures up to 2048 px. The viewer must support `EXT_meshopt_compression`.

## Warnings

- `Animation is not supported in <format>; exported the rest pose`: obj, stl and ply carry no skin or clips. Use glb or gltf to keep the animation.
- `USDZ export is static: no skinning or animation`: usdz is static only.
- `Texture resize skipped: no image decoder in this environment`: `--optimize max` could not shrink textures.

Formats marked `PBR materials: no` (obj, stl, ply) keep geometry only. Custom TSL and graph materials export as standard PBR approximations (color, roughness, metalness, emissive), so a toon or glass look will not match the render.

## Example: web GLB

```bash
npx zee-tool export hero-stylized --format glb --optimize web
# writes zee/exports/hero-stylized.glb
```

## Recipe: FBX (best effort, through Blender)

Zee Tool does not write FBX itself. Export GLB, then convert with a local Blender install (not run or installed by Zee Tool; `blender` must be on your PATH):

```bash
npx zee-tool export hero-stylized --format glb --out zee/exports/hero-stylized.glb
blender -b --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='zee/exports/hero-stylized.glb'); bpy.ops.export_scene.fbx(filepath='zee/exports/hero-stylized.fbx', bake_anim=True)"
```

Say in your answer that the FBX comes from Blender's importer and exporter, so materials and rig names may differ from the GLB. Check it in the target tool.

## Troubleshooting

The CLI prints these texts and exits non-zero (exit code 2 for usage errors):

- `Missing --format. Valid formats: <list>` and `Unknown format "<id>". Valid formats: <list>`: use an id from the list.
- `Unknown optimize level "<x>". Valid levels: none, web, max`: use one of those.
- `Chromium not found. Run \`npx playwright install chromium\` or set ZEE_CHROMIUM_PATH.`: do what it says, then run again.
- `No object "<target>" in the workspace`: the id is the file name without `.object.json`; look in `zee/objects/` or pass the path.
- `Nothing to export: no meshes under the selected object`: the object has no mesh. Fix it with `zee-object` or `zee-mesh`.
- `Export did not finish`: try `--software`.

## Rules

- Use only the options above. Do not edit `references/formats.md`: it is generated.
- Do not commit or delete files in `zee/exports/` unless the user asks.
- Never claim FBX support without the Blender step.
