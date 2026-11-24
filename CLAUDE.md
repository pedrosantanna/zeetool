# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Zee Tool is

An open-source toolkit for AI-assisted production of 3D assets (illustrations, game characters, UI icons, animated loops and the 3D files behind them) built on Three.js, with a simplified Figma-like interface. The UI uses the Toolcraft stack (React, Vite, Tailwind, Base UI) and borrows its visual language, but the shell (inventory, tabs, drawer, viewport) is Zee Tool's own code; see `docs/superpowers/spikes/2026-11-24-toolcraft-fit.md`. Agents build meshes, rigs, animations and shaders through skills; the human fine-tunes in the UI; everything lives as files in the repository where the tool runs.

**Status:** initial version implemented (phases 0–3 and 5 of `docs/superpowers/plans/`; the master plan's phase 4, characters, was merged into phase 3 and built procedurally). The design document `docs/superpowers/specs/2026-11-24-zee-tool-design.md` is the source of intent; the per-phase plans record the decisions taken. Every external library or asset is credited in `docs/REFERENCES.md`.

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

- `packages/engine`: Three.js core, no React. Four entry points with a hard rule about where code may live:
  - `@zee-tool/engine` (root): Node-safe only — zod schemas (object v3, scene v1, material incl. node graphs), workspace protocol, preset data (shader params, render/video, lighting), timeline evaluation, export format data, `zee.config` validation. The CLI imports it, so nothing here may import `three/webgpu` or touch the DOM (type-only imports are fine).
  - `@zee-tool/engine/stage`: browser-only — `Stage` (object and scene mode, materials, rigs, timeline, picking/gizmo, post), TSL material builders, image/video/GIF renderers, exporters.
  - `@zee-tool/engine/mesh` and `@zee-tool/engine/rig`: Node-safe `three` core only — primitives, CSG (`three-bvh-csg/src/index.js` deep import), mannequin generator, humanoid bone map, loop clips, deformers, retarget.
  - engine and cli compile with `module: NodeNext`: relative imports must end in `.js`. The app and its tests alias the engine to its source (`packages/app/vite.config.ts`, `vitest.config.ts`), so engine edits need no rebuild there; the cli consumes `dist/` (run `pnpm --filter @zee-tool/engine build`).
- `packages/app`: the UI, on the Toolcraft stack (React, Vite, Tailwind, Base UI) with its own shell. `src/vite/workspacePlugin.ts` is Node-side (compiled to `dist-node/` by `tsconfig.node.json` — add new Node files to its `include`): it serves and validates `/__zee/{index,file,asset,builtin,config}` and pushes `zee:workspace` HMR events. `?render=<path>&preset=…` (and `&export=<format>`) switches `main.tsx` to `RenderView`, the page the CLI drives headlessly; results come back as base64 chunks in `window.__zeeRenderChunks`.
- `packages/cli`: the `zee-tool` binary (`init`, `dev`, `validate`, `render`, `export`, `eject`). `render`/`export` start `runDev` on a free port and drive Chromium through playwright-core (`ZEE_CHROMIUM_PATH` or `npx playwright install chromium`). The `prebuild` syncs `skills/` into `template/skills/` with `scripts/sync-template-skills.mjs`; tests compare those copies.
- `skills/`: harness-agnostic `SKILL.md` files and hooks (`zee-object`, `zee-mesh`, `zee-shader`, `zee-render`, `zee-scene`, `zee-rig`, `zee-animate`, `zee-character`, `zee-export`, `zee-ui`). `packages/cli/template/skills/` is a build-time copy of it.
- `examples/zee/`: committed copy of the workspace template, used by `pnpm dev`.
- `scripts/`: repo scripts (`make-fixtures.mjs`, `gen-schema-docs.mjs`, `pack-check.mjs`).
- `docs/media/`: README screenshots, rendered with `zee-tool render` from `examples/zee`.
- `packages/engine/assets/`: generated CC0 matcaps served as `builtin:` textures; `assets/base/primitives/` holds the cube fixture. Characters, loops and environments are procedural — no third-party meshes are redistributed (downloading CC0 packs needs the maintainer's go-ahead).

User workspace (`zee/`, created by `init`): `objects/`, `scenes/`, `shaders/` (`*.tsl.js` modules with no imports), `presets/`, `renders/` (incl. `.thumbs/` for Home), `exports/`, `skills/`, `zee.config.ts`, and `app/` after `eject` (then `dev` serves it).

Data flow: agent writes files in `zee/` → file watcher reloads the tab → human edits in the UI → the app writes back to the same files through `commitObject`/`commitScene` in `App.tsx`. Every save goes through that helper so undo history (`state/history.ts`, file-text based, skips entries the agent changed on disk), echo detection (`lastSaved`) and "disk wins at gesture end" stay consistent. No state may live only in memory.

Distribution is "workspace + eject": the engine is an npm dependency by default, and `eject` copies the app source into `zee/app/` as a one-way move. Keep the extension API (`zee.config.ts`: material, render and video presets and budgets today; lighting presets and panels are planned) rich enough that eject stays rare.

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
- GLB is the canonical mesh format. Export runs GLTFExporter then glTF-Transform (prune, dedup, weld, quantize, meshopt); readers must register `ALL_EXTENSIONS` and the meshopt decoder. USDZ is static only. FBX is not exported: the `zee-export` skill documents converting the GLB with Blender.
- Video and GIF go through WebCodecs (mediabunny) and gifenc. Exports are deterministic: frames are rendered at `i / fps` via `Stage.setTime`, and skinned meshes are re-posed per frame (never `mixer.update(delta)` during export).
- Headless rendering uses Playwright + Chromium with WebGL2. headless-gl is for unit tests only.
- Humanoid rigs use VRM 1.0 bone names (`rig/types.ts`); bind poses have identity rotations; loop clips write absolute quaternions. Deformer angles are degrees everywhere.
- Geometry operations use three-mesh-bvh / three-bvh-csg; CSG output may contain T-junctions, so only empty results warn.
- Materials: `materials: []` means the mesh's own materials; otherwise `materials[0]` applies to every mesh (presets, `*.tsl.js` modules, or node graphs compiled to TSL).

## Rules for agents working here

- Skills follow the Agent Skills `SKILL.md` format and must not depend on a vendor-specific tool. Agents act through files and the `zee-tool` CLI, never through the DOM.
- Any new dependency or redistributed asset needs an entry in `docs/REFERENCES.md` with license and a `verified` status. Only CC0, CC-BY, MIT or equivalent licenses are allowed under `assets/`. Never add Mixamo, Ready Player Me or share-alike assets.
- Object and Scene schemas are versioned; a schema change ships with a migration, regenerated skill references (`pnpm docs:schema`) and synced copies in `examples/zee/skills/` (the cli template is synced by its build).
- Tests: Vitest everywhere (engine/cli in Node, app components in jsdom with `// @vitest-environment jsdom`); Playwright e2e in `packages/app/e2e/` import `test` from `helpers/test.ts`. Anything needing a GPU is verified in e2e or a headless scratch page, never in unit tests.
- Keep `packages/engine` free of React and DOM APIs.

## UI conventions

- Follow Toolcraft's visual language and reuse its components where they fit. For anything it lacks, follow Apple Human Interface Guidelines.
- Layout: inventory on the left, viewport with tabs in the center, contextual parameter drawer on the right (Figma-style sections), timeline at the bottom when the selection animates.
- Only the active tab renders; inactive tabs suspend their render loop and release GPU resources after a timeout.
- The FPS/frame-time indicator is always visible in the viewport.
- Every component implements every state (empty, loading, error, disabled, hover, focus, active, selected) and the keyboard shortcuts a Figma user expects.

## Language

Code, comments, documentation and skills are written in English. Conversation with the maintainer may be in Portuguese.
