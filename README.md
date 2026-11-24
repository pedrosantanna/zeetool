# Zee Tool

Zee Tool is an open-source toolkit for AI-assisted production of 3D assets: illustrations, game characters, UI icons, animated loops and the 3D files behind them. It is built on Three.js and has a simplified, Figma-like interface. Agents build meshes, rigs, animations and shaders through skills; you fine-tune the result in the UI; everything lives as plain files in the repository where the tool runs.

| | | |
| --- | --- | --- |
| ![Toon torus](docs/media/toon-torus.png) | ![CSG bracket](docs/media/csg-bracket.png) | ![Stylized character](docs/media/hero-stylized.png) |
| Toon shader preset | Procedural CSG | Generated character |

Rendered with `zee-tool render` from `examples/zee`.

## Features

- **Objects**: `*.object.json` files with a mesh (GLB or procedural), materials, an optional rig, deformers and their own animations.
- **Materials and shaders**: built-in TSL presets (pbr, toon, pixel, matcap, clay, glass), custom TSL modules, and node-graph materials.
- **Procedural CSG**: build meshes from primitives, boolean operations, transforms and extrusions.
- **Scenes, lighting and timeline**: compose object instances with cameras, lighting presets, environment, post effects and keyframed tracks.
- **Characters and animation**: parametric rigged humanoids (style, height, build), procedural loops (idle, walk, run, jump, wave, dance), GLB clips, retargeting by a VRM-style bone map.
- **Render**: PNG, WebP and JPG stills, MP4 and WebM video, and GIF from named presets, headless through Chromium.
- **Export**: GLB, glTF, OBJ, STL, PLY and USDZ, with web optimization. FBX through a local Blender (recipe in the `zee-export` skill).
- **Extension and eject**: `zee.config.ts` adds material, render and video presets and validation budgets; `zee-tool eject` copies the app into `zee/app/` when you need to change it.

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
pnpm dev               # app on http://localhost:3002, workspace in examples/zee
```

## Use it with agents

Zee Tool ships harness-agnostic skills in `skills/` (`zee-object`, `zee-mesh`, `zee-shader`, `zee-render`, `zee-scene`, `zee-rig`, `zee-animate`, `zee-character`, `zee-export`, `zee-ui`). `init` copies them to `zee/skills/`. Agents work through those files and the `zee-tool` CLI, never through the browser.

- **Claude Code**: copy or symlink the skills into `.claude/skills/`, for example `ln -s ../../zee/skills/zee-object .claude/skills/zee-object` for each skill (or copy `zee/skills/*`).
- **Codex, Cursor and others**: point the agent at the `zee/skills/` folder, following that tool's own documentation for skills or rules. The skills are plain Markdown with a `SKILL.md` per folder.

See `skills/README.md` for what each skill does.

## Repository layout

```
packages/engine   Three.js core: schemas, shader presets, rig, deformers, animation, exporters, renderer
packages/app      the UI (React, Vite, Tailwind, Base UI) with its own shell
packages/cli      the zee-tool binary
skills/           SKILL.md files for agents
examples/zee/     example workspace used by pnpm dev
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
