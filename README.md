# Zee Tool

Zee Tool is an open-source toolkit for AI-assisted production of 3D assets: illustrations, game characters, UI icons, animated loops and the 3D files behind them. It is built on Three.js and has a simplified, Figma-like interface. Agents build meshes, rigs, animations and shaders through skills; you fine-tune the result in the UI; everything lives as plain files in the repository where the tool runs.

| | | |
| --- | --- | --- |
| ![Toon torus](docs/media/toon-torus.png) | ![CSG bracket](docs/media/csg-bracket.png) | ![Stylized character](docs/media/hero-stylized.png) |
| Toon shader preset | Procedural CSG | Generated character |

Committed screenshots, rendered with `zee-tool render` from the fixture workspace in `packages/app/e2e/fixtures/workspace`.

## Features

- **Objects**: `*.object.json` files with a mesh (GLB or procedural), materials, an optional rig, deformers and their own animations.
- **Styles**: twenty looks (illustration, felt, clay, riso, hologram and more) that set material, lights, shadow, background and post in one field.
- **Materials and shaders**: built-in TSL presets (pbr, toon, pixel, matcap, clay, glass), custom TSL modules, and node-graph materials.
- **Procedural CSG**: build meshes from primitives, boolean operations, transforms and extrusions.
- **Scenes, lighting and timeline**: compose object instances with cameras, lighting presets, environment, post effects and keyframed tracks.
- **Characters and animation**: parametric rigged humanoids (style, height, build), procedural loops (idle, walk, run, jump, wave, dance), GLB clips, retargeting by a VRM-style bone map.
- **Render**: PNG, WebP and JPG stills, MP4 and WebM video, and GIF from named presets, headless through Chromium.
- **Export**: GLB, glTF, OBJ, STL, PLY and USDZ, with web optimization. FBX through a local Blender (recipe in the `zee-export` skill).
- **Extension and eject**: `zee.config.ts` adds material, render and video presets and validation budgets; `zee-tool eject` copies the app into `zee/app/` when you need to change it.

## Styles

A style is a whole look in one field, `look.style`: material, lights, ground shadow, background and post processing together. Twenty ship with the engine, from `source` (your own materials, untouched) to flat illustration, felt, riso print and a hologram. Each one has its own parameters in `look.params`, tuned in the Visual tab or in the file, and a fit recipe for the geometry and camera it suits (`zee-style`). Switching style never changes the mesh or the object file's other data.

| | | | |
| --- | --- | --- | --- |
| ![Source](docs/media/styles/source.jpg) | ![Illustration](docs/media/styles/illustration.jpg) | ![Line art](docs/media/styles/lineart.jpg) | ![Grain](docs/media/styles/grain.jpg) |
| [`source`](skills/zee-style/references/styles.md#source-source) | [`illustration`](skills/zee-style/references/styles.md#illustration-illustration) | [`lineart`](skills/zee-style/references/styles.md#lineart-line-art) | [`grain`](skills/zee-style/references/styles.md#grain-grain) |
| ![Toon](docs/media/styles/toon.jpg) | ![Pixel](docs/media/styles/pixel.jpg) | ![Retro](docs/media/styles/retro.jpg) | ![Dither](docs/media/styles/dither.jpg) |
| [`toon`](skills/zee-style/references/styles.md#toon-toon) | [`pixel`](skills/zee-style/references/styles.md#pixel-pixel) | [`retro`](skills/zee-style/references/styles.md#retro-retro) | [`dither`](skills/zee-style/references/styles.md#dither-dither) |
| ![Subsurface](docs/media/styles/subsurface.jpg) | ![Vinyl](docs/media/styles/vinyl.jpg) | ![Clay](docs/media/styles/clay.jpg) | ![Felt](docs/media/styles/felt.jpg) |
| [`subsurface`](skills/zee-style/references/styles.md#subsurface-subsurface) | [`vinyl`](skills/zee-style/references/styles.md#vinyl-vinyl) | [`clay`](skills/zee-style/references/styles.md#clay-clay) | [`felt`](skills/zee-style/references/styles.md#felt-felt) |
| ![Low poly](docs/media/styles/lowpoly.jpg) | ![Poster](docs/media/styles/poster.jpg) | ![Riso](docs/media/styles/riso.jpg) | ![Ink](docs/media/styles/ink.jpg) |
| [`lowpoly`](skills/zee-style/references/styles.md#lowpoly-low-poly) | [`poster`](skills/zee-style/references/styles.md#poster-poster) | [`riso`](skills/zee-style/references/styles.md#riso-riso) | [`ink`](skills/zee-style/references/styles.md#ink-ink) |
| ![Hatch](docs/media/styles/hatch.jpg) | ![Wire](docs/media/styles/wire.jpg) | ![Hologram](docs/media/styles/hologram.jpg) | ![Ocean](docs/media/styles/ocean.jpg) |
| [`hatch`](skills/zee-style/references/styles.md#hatch-hatch) | [`wire`](skills/zee-style/references/styles.md#wire-wire) | [`hologram`](skills/zee-style/references/styles.md#hologram-hologram) | [`ocean`](skills/zee-style/references/styles.md#ocean-ocean) |

The same test set in every style: a scene of three shapes, the walking character, a delivery box and a textured GLB. Rendered with `pnpm styles:sheet` (`scripts/style-sheet.mjs`) and scaled to 800 px. Set one from the CLI with `npx zee-tool style <id|path> --style felt`.

## Quick start

In the repository where you want the assets:

```bash
npx zee-tool init      # creates zee/ with the skills and a config file
npx zee-tool dev       # opens the app on http://localhost:3002
```

Rendering and exporting need Chromium: run `npx playwright install chromium`, or set `ZEE_CHROMIUM_PATH` to an existing Chromium or Chrome binary.

From source (Node 22 or newer, pnpm 10):

```bash
pnpm install
pnpm dev               # app on http://localhost:3002, workspace in examples/zee (a copy of the init template)
```

## Use it with agents

Zee Tool ships harness-agnostic skills in `skills/` (`zee-object`, `zee-mesh`, `zee-shader`, `zee-style`, `zee-render`, `zee-scene`, `zee-rig`, `zee-animate`, `zee-character`, `zee-export`, `zee-ui`). `init` copies them to `zee/skills/`. Agents work through those files and the `zee-tool` CLI, never through the browser.

- **Claude Code**: copy or symlink the skills into `.claude/skills/`, for example `ln -s ../../zee/skills/zee-object .claude/skills/zee-object` for each skill (or copy `zee/skills/*`).
- **Codex, Cursor and others**: point the agent at the `zee/skills/` folder, following that tool's own documentation for skills or rules. The skills are plain Markdown with a `SKILL.md` per folder.

See `skills/README.md` for what each skill does.

## Repository layout

```
packages/engine   Three.js core: schemas, shader presets, rig, deformers, animation, exporters, renderer
packages/app      the UI (React, Vite, Tailwind, Base UI) with its own shell
packages/cli      the zee-tool binary
skills/           SKILL.md files for agents
examples/zee/     workspace used by pnpm dev (a copy of the init template)
assets/base/      redistributed CC0 base assets, each with a license
docs/             design spec, REFERENCES.md, media
scripts/          fixtures, doc generation, packaging check
```

A user workspace (`zee/`) holds `objects/`, `scenes/`, `shaders/`, `presets/`, `renders/`, `exports/`, `skills/` and `zee.config.ts`.

## Development

```bash
pnpm install
pnpm typecheck         # tsc -b across packages
pnpm test              # vitest, all packages
pnpm test:e2e          # Playwright, packages/app
pnpm build             # engine, cli, app
pnpm docs:schema       # regenerate skills/*/references/*.md
pnpm fixtures          # regenerate cube.glb fixtures
pnpm pack:check        # build, pack and install the packages in a fresh project
```

The design document is `docs/superpowers/specs/2026-11-24-zee-tool-design.md`; `CLAUDE.md` has the rules for agents working on this repository.

## Credits

Every external library and asset is listed with its license in [docs/REFERENCES.md](docs/REFERENCES.md).

## License

MIT, see [LICENSE](LICENSE). Redistributed assets keep their own licenses next to them in `assets/base/`.
