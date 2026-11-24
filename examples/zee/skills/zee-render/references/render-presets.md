# Render presets

Generated from the engine by `pnpm docs:schema`. Do not edit by hand.

Use the `id` with `npx zee-tool render <id|path> --preset <id>`. Width and height are in pixels (maximum 8192). Effective supersample is the factor actually used: the largest of 4, 2 and 1 that does not exceed the preset's supersample and keeps the internal render within 8192 px.

| id | Label | Group | Size | Format | Transparent | Supersample | Effective supersample | Quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `instagram-post` | Instagram post | social | 1080x1080 | png | no | 2 | 2 |  |
| `instagram-portrait` | Instagram portrait | social | 1080x1350 | png | no | 2 | 2 |  |
| `instagram-story` | Instagram story | social | 1080x1920 | png | no | 2 | 2 |  |
| `x-post` | X post | social | 1600x900 | png | no | 2 | 2 |  |
| `linkedin-post` | LinkedIn post | social | 1200x627 | png | no | 2 | 2 |  |
| `hd` | HD 1080p | screen | 1920x1080 | png | no | 2 | 2 |  |
| `uhd` | UHD 4K | screen | 3840x2160 | png | no | 2 | 2 |  |
| `appstore-6.9` | App Store 6.9″ | screen | 1320x2868 | png | no | 2 | 2 |  |
| `app-icon` | App icon | icon | 1024x1024 | png | yes | 4 | 4 |  |
| `sticker` | Sticker | icon | 512x512 | webp | yes | 4 | 4 | 0.92 |
