# Lighting and video presets

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

## Lighting presets

Use the id in `lighting.preset`. Intensities are for physically based lights and are multiplied by `lighting.intensity`.

| id | Label | Lights |
| --- | --- | --- |
| `studio` | Studio | directional 3 at [3, 4, 2]; directional 1 at [-4, 2, 1]; directional 2 at [0, 3, -4]; hemisphere 0.4 |
| `softbox` | Softbox | hemisphere 1.2; spot 2 at [0, 5, 2] angle 60 |
| `rim` | Rim | directional 3 at [3, 2, -3]; directional 3 at [-3, 2, -3]; ambient 0.15 |
| `flat` | Flat | ambient 1; hemisphere 0.8 |
| `dramatic` | Dramatic | spot 6 at [2, 5, 1] angle 25; ambient 0.05 |
| `outdoor` | Outdoor | directional 4 at [5, 8, 3] shadow; hemisphere 0.8 |
| `none` | None | no lights |

## Video presets

Use the id with `npx zee-tool render <scene-id|path> --preset <id>`. Output goes to `zee/renders/<sceneId>-<presetId>.<container>`. Bitrate is in megabits per second.

| id | Label | Group | Size | FPS | Container | Codec | Bitrate | Max colors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `reel` | Reel / Story | social | 1080x1920 | 30 | mp4 | avc | 12 |  |
| `square-video` | Square video | social | 1080x1080 | 30 | mp4 | avc | 10 |  |
| `x-video` | X video | social | 1280x720 | 30 | mp4 | avc | 8 |  |
| `hd-30` | HD 1080p30 | screen | 1920x1080 | 30 | mp4 | avc | 16 |  |
| `hd-60` | HD 1080p60 | screen | 1920x1080 | 60 | mp4 | avc | 24 |  |
| `uhd-30` | UHD 4K30 | screen | 3840x2160 | 30 | mp4 | avc | 45 |  |
| `master-60` | Master 1080p60 (high bitrate) | master | 1920x1080 | 60 | mp4 | avc | 50 |  |
| `webm-hd` | WebM 1080p30 | screen | 1920x1080 | 30 | webm | vp9 | 12 |  |
| `gif-square` | GIF square | gif | 600x600 | 15 | gif |  |  | 256 |
| `gif-wide` | GIF wide | gif | 800x450 | 15 | gif |  |  | 256 |
