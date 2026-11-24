# Export formats

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

Use the `id` with `npx zee-tool export <id|path> --format <id> [--optimize none|web|max] [--out <file>]`. The default output is `zee/exports/<id>.<ext>`.

| id | Label | Extension | MIME type | Animation and skinning | PBR materials |
| --- | --- | --- | --- | --- | --- |
| `glb` | glTF Binary (.glb) | `.glb` | `model/gltf-binary` | yes | yes |
| `gltf` | glTF (.gltf) | `.gltf` | `model/gltf+json` | yes | yes |
| `obj` | Wavefront OBJ (.obj) | `.obj` | `text/plain` | no | no |
| `stl` | STL (.stl) | `.stl` | `model/stl` | no | no |
| `ply` | PLY (.ply) | `.ply` | `application/octet-stream` | no | no |
| `usdz` | USDZ (.usdz) | `.usdz` | `model/vnd.usdz+zip` | no | yes |

## Warnings

Warnings are printed after the export; the file is still written.

- `Animation is not supported in <format>; exported the rest pose`: the object has animation clips or a skin and the format cannot carry them (obj, stl, ply). The file holds the rest pose.
- `USDZ export is static: no skinning or animation`: usdz never carries skinning or animation.
- `Texture resize skipped: no image decoder in this environment`: `--optimize max` could not shrink textures; the geometry is still optimized.

## Optimize levels (glb and gltf)

- `none`: no changes to geometry or textures.
- `web`: prune, dedup, weld and quantize.
- `max`: `web` plus meshopt compression and textures up to 2048 px.
