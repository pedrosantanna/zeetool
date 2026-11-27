# Zee Tool

Make 3D illustrations, characters, icons and short animated loops with an AI agent, then fine-tune them by hand in a small Figma-like editor.

You ask your agent (Claude Code, Codex, Cursor or any other that reads skill files) for "a felt-style delivery box" or "a stylized character waving". The agent writes plain files into a `zee/` folder in your project. Zee Tool opens those files in the browser, where you can move the camera, change the style, tweak materials and scrub the timeline. Every change you make is saved back to the same files, so the agent and you always work on one copy.

| | | |
| --- | --- | --- |
| ![Toon torus](docs/media/toon-torus.png) | ![CSG bracket](docs/media/csg-bracket.png) | ![Stylized character](docs/media/hero-stylized.png) |
| Toon shader preset | Shape built from primitives | Generated character |

> **Status:** early and moving fast. It works end to end (create, edit, render, export), but file formats and the UI still change between versions, and it is not on npm yet.

## What you can make

- **Objects**: meshes from a GLB file or built from primitives with boolean cuts, extrusions and transforms.
- **Characters**: rigged humanoids you shape by height, build and style, with ready loops (idle, walk, run, jump, wave, dance).
- **Scenes**: several objects together, with cameras, lighting presets, environment, post effects and keyframed animation.
- **Images and video**: PNG, WebP and JPG stills, MP4 and WebM video and GIFs, in social and professional formats.
- **3D files**: GLB, glTF, OBJ, STL, PLY and USDZ, optimized for the web. FBX goes through Blender (the `zee-export` skill explains how).

## Styles

A style is a complete look in one setting: material, lights, ground shadow, background and post processing. Twenty come built in. Switching style never touches the mesh, so you can try a dozen looks on the same object in a minute.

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

Each tile is the same test set (three shapes, a walking character, a box and a textured model) in one style. Every style has its own parameters, which you can change in the editor or in the file.

## Try it

You need Node 22 or newer and pnpm 10.

```bash
git clone https://github.com/pedrosantanna/zeetool.git
cd zeetool
pnpm install
pnpm dev
```

The editor opens on http://localhost:3002 with a sample workspace from `examples/zee/`.

To render images, video or GIFs from the command line you also need Chromium: run `npx playwright install chromium`, or point `ZEE_CHROMIUM_PATH` at a Chrome or Chromium you already have.

### In your own project

Once the package is published, these two commands will set up a `zee/` folder in any repository and open the editor on it:

```bash
npx zee-tool init
npx zee-tool dev
```

Until then, build the CLI from this repository (`pnpm build`) and run `node <path-to-zeetool>/packages/cli/bin/zee-tool.mjs init` inside your project.

## Working with an agent

Zee Tool teaches agents through skills: one folder per topic with a `SKILL.md` in plain Markdown. They cover objects, meshes, shaders, styles, scenes, rigs, animation, characters, rendering, export and the editor. `init` copies them into `zee/skills/`.

For Claude Code, link or copy them into `.claude/skills/`:

```bash
mkdir -p .claude/skills && cp -R zee/skills/zee-* .claude/skills/
```

For Codex, Cursor and other tools, point the agent at `zee/skills/` the way that tool loads skills or rules. Agents only touch files and the `zee-tool` command line; they never click around in the browser. [`skills/README.md`](skills/README.md) lists what each skill does.

A typical round looks like this:

1. You ask the agent for something ("a clay mug with a chipped rim, three-quarter view").
2. The agent writes `zee/objects/mug.object.json` and its mesh.
3. The editor reloads it right away. You adjust the camera, the style or a color.
4. You ask for a render (`npx zee-tool render mug --preset instagram-post`) or an export, and the files land in `zee/renders/` or `zee/exports/`.

## Commands

| Command | What it does |
| --- | --- |
| `zee-tool init` | Creates the `zee/` workspace with skills and a config file |
| `zee-tool dev` | Opens the editor on the workspace |
| `zee-tool validate` | Checks every object file and its mesh |
| `zee-tool render` | Renders an object or scene to an image, video or GIF |
| `zee-tool export` | Exports to GLB, glTF, OBJ, STL, PLY or USDZ |
| `zee-tool style` | Sets the style of an object from the command line |
| `zee-tool eject` | Copies the editor's source into `zee/app/` so you can change it |

`zee.config.ts` in your workspace adds your own material, render and video presets and size budgets, so most projects never need to eject.

## Inside the repository

```
packages/engine         the 3D core on Three.js: file formats, shaders, styles, rigs, animation, render and export
packages/app            the editor (React, Vite, Tailwind)
packages/app-toolcraft  a fork of the Toolcraft runtime that the next editor is being built on
packages/cli            the zee-tool command
skills/                 the agent skills
examples/zee/           the sample workspace used by pnpm dev
docs/                   design notes, credits, screenshots
```

Rendering uses WebGPU with a WebGL2 fallback, and every shader is a TSL node material, so it runs the same in the editor and in headless renders.

## Contributing

```bash
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

The design document lives in `docs/superpowers/specs/2026-11-24-zee-tool-design.md`. [`CLAUDE.md`](CLAUDE.md) has the conventions for anyone (human or agent) changing the code. New dependencies and assets need an entry with their license in [`docs/REFERENCES.md`](docs/REFERENCES.md).

## License

MIT, see [LICENSE](LICENSE). Every library and asset Zee Tool uses is credited with its license in [`docs/REFERENCES.md`](docs/REFERENCES.md).
