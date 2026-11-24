# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Zee Tool is

An open-source toolkit for AI-assisted production of 3D assets (illustrations, game characters, UI icons, animated loops and the 3D files behind them) built on Three.js, with a simplified Figma-like interface. The UI uses the Toolcraft stack (React, Vite, Tailwind, Base UI) and borrows its visual language, but the shell (inventory, tabs, drawer, viewport) is Zee Tool's own code; see `docs/superpowers/spikes/2026-11-24-toolcraft-fit.md`. Agents build meshes, rigs, animations and shaders through skills; the human fine-tunes in the UI; everything lives as files in the repository where the tool runs.

**Status: greenfield, no code yet.** The design document is the source of truth: `docs/superpowers/specs/2026-11-24-zee-tool-design.md`. Read it before proposing architecture. Every external library or asset is credited in `docs/REFERENCES.md`.

## Commands

```bash
pnpm install
pnpm fixtures                             # regenerate cube.glb fixtures (committed)
pnpm docs:schema                          # regenerate skills/zee-object/references/object-schema.md
pnpm typecheck                            # tsc -b across packages
pnpm test                                 # vitest run, all packages
pnpm --filter @zee-tool/engine test -- <file>   # single engine test file
pnpm test:e2e                             # Playwright, packages/app (ZEE_CHROMIUM_PATH=<chrome binary> reuses a local Chromium)
pnpm build                                # engine, cli (tsc), app (vite)
pnpm dev                                  # app on http://localhost:3002; needs examples/zee
pnpm pack:check                           # build, pack engine/app/cli, install in a tmp project, run init + validate (never publishes)
npx zee-tool init [--eject]               # create zee/ workspace in a user repo
npx zee-tool dev | validate               # run the app; check object files (parse + GLB exists)
npx zee-tool render | export | eject      # image/video/GIF render, 3D export, copy the app into zee/app/
```

## Repository layout and data flow

pnpm monorepo:

- `packages/engine`: Three.js core (schemas, shader presets, rig/retarget, deformers, animation, exporters, headless renderer). No React. Must run in the browser and under Playwright.
- `packages/app`: the UI, on the Toolcraft stack (React, Vite, Tailwind, Base UI) with its own shell. Depends on engine only through its public API.
- `packages/cli`: the `zee-tool` binary.
- `skills/`: harness-agnostic `SKILL.md` files and hooks (`zee-object`, `zee-mesh`, `zee-shader`, `zee-render`, `zee-scene`, `zee-rig`, `zee-animate`, `zee-character`, `zee-export`, `zee-ui`). `packages/cli/template/skills/` is a build-time copy of it.
- `examples/zee/`: committed copy of the workspace template, used by `pnpm dev`.
- `scripts/`: repo scripts (`make-fixtures.mjs`, `gen-schema-docs.mjs`, `pack-check.mjs`).
- `docs/media/`: README screenshots, rendered with `zee-tool render` from `examples/zee`.
- `assets/base/`: redistributed CC0 meshes, rigs, loops, HDRIs, matcaps, each with a LICENSE next to it.

User workspace (`zee/`, created by `init`): `objects/`, `scenes/`, `shaders/`, `presets/`, `renders/`, `skills/`, `zee.config.ts`.

Data flow: agent writes files in `zee/` → file watcher reloads the tab → human edits in the UI → the engine writes back to the same files. No state may live only in memory; undo operates on file patches.

Distribution is "workspace + eject": the engine is an npm dependency by default, and `eject` copies the app source into `zee/app/` as a one-way move. Keep the extension API (`zee.config.ts`: presets, panels, exporters, render hooks, skills) rich enough that eject stays rare.

## Conceptual model

A simplified reading of Maya. Terms are fixed; use them consistently in code, UI and skills.

- **Stage**: the 3D space in a viewport tab.
- **Object** (`*.object.json` + GLB + TSL modules): mesh, materials, optional rig, optional deformers (lattice, blend shapes), own animations and loops.
- **Scene / Composition** (`*.scene.json`): object instances, cameras, lighting, environment, post-processing, render settings, scene-level animations and loops that may drive or ignore object loops.
- **Character**: an Object subtype from a parametric rigged base (height, build, gender presentation as a blend axis, style: stylized/realistic/videogame) with basic loops.
- **Presets**: JSON for shaders, lighting, cameras and render output (social and professional video formats).
- Either a scene or a lone object can be rendered.

## Key technical decisions

- `WebGPURenderer` with WebGL2 fallback. Shaders are **TSL node materials only**; `ShaderMaterial` and `onBeforeCompile` are forbidden because they do not work on WebGPURenderer and are not serializable.
- GLB is the canonical mesh format. Export runs GLTFExporter then glTF-Transform. USDZ is static only. FBX is best-effort (third-party exporter or Blender headless in CI) and must be labelled as such in the UI.
- Video and GIF go through WebCodecs (mediabunny or CCapture v2) and gifenc. ffmpeg.wasm is opt-in only.
- Headless rendering uses Playwright + Chromium with WebGL2. headless-gl is for unit tests only.
- Humanoid rigs follow a VRM-style bone map (three-vrm) so loops retarget across bases.
- Geometry operations use three-mesh-bvh / three-bvh-csg, with Manifold as the watertight fallback.
- Tests: Vitest for engine, Playwright snapshots for renders and UI.

## Rules for agents working here

- Skills follow the Agent Skills `SKILL.md` format and must not depend on a vendor-specific tool. Agents act through files and the `zee-tool` CLI, never through the DOM.
- Any new dependency or redistributed asset needs an entry in `docs/REFERENCES.md` with license and a `verified` status. Only CC0, CC-BY, MIT or equivalent licenses are allowed under `assets/`. Never add Mixamo, Ready Player Me or share-alike assets.
- Object and Scene schemas are versioned; a schema change ships with a migration.
- Keep `packages/engine` free of React and DOM APIs.

## UI conventions

- Follow Toolcraft's visual language and reuse its components where they fit. For anything it lacks, follow Apple Human Interface Guidelines.
- Layout: inventory on the left, viewport with tabs in the center, contextual parameter drawer on the right (Figma-style sections), timeline at the bottom when the selection animates.
- Only the active tab renders; inactive tabs suspend their render loop and release GPU resources after a timeout.
- The FPS/frame-time indicator is always visible in the viewport.
- Every component implements every state (empty, loading, error, disabled, hover, focus, active, selected) and the keyboard shortcuts a Figma user expects.

## Language

Code, comments, documentation and skills are written in English. Conversation with the maintainer may be in Portuguese.
