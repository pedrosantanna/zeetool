# Zee Tool Phase 5 — Industry Export, Validation, Extension API, Eject, Shader Node Editor, Packaging

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Assets leave Zee Tool in industry formats from the UI and the CLI; workspaces can be validated against budgets, extended through `zee.config.ts`, or ejected; shaders get an advanced node view; the CLI is installable with `npx` from a packed tarball.

**Architecture:** Export runs in the browser (three exporters need DOM APIs) through the same headless path as rendering. GLB/glTF are post-processed with glTF-Transform (prune, dedup, weld, quantize, meshopt). A node-graph material kind (`graph`) compiles to TSL and is edited in a node view next to the preset bar. The extension API is a typed object loaded by Vite from `zee/zee.config.ts`.

**Tech Stack:** three 0.187 exporters (`GLTFExporter`, `OBJExporter`, `STLExporter`, `PLYExporter`, `USDZExporter`), `@gltf-transform/core` + `functions` + `extensions`, `meshoptimizer`, React 19, Base UI.

**Spec:** design doc sections 6–8, 10, 12 (Phase 5). FBX: no reliable JS exporter — the export dialog offers GLB and documents conversion with Blender (`blender -b --python-expr …`) in the `zee-export` skill (ruling; no unverified exporter dependency). Optional MCP server is deferred (design doc marks it optional).

## Global Constraints
- All earlier constraints. Export outputs go to `zee/exports/<id>.<ext>` unless `--out` is given (template gains `exports/.gitignore` with `*` / `!.gitignore`).
- Skinned meshes and animations export only to GLB/glTF (others export the bind-pose mesh and warn `Animation is not supported in <format>; exported the rest pose`). USDZ is static (`USDZ export is static: no skinning or animation`).
- Budgets (validate): defaults 500 000 triangles per object, 4096 px max texture side; overridable by `--max-tris`, `--max-texture` and `zee.config.ts` `budgets`.

## Review Focus
1. Exported GLB re-imports with the same mesh count, triangle count (±0) and skin/animation counts. → 5.1 tests (Node round-trip with glTF-Transform `NodeIO`).
2. An export of an object with a missing GLB or a failing shader module reports the problem and does not write a partial file. → 5.1/5.2.
3. A `zee.config.ts` that throws or has the wrong shape keeps the app usable and shows `zee.config.ts: <message>` in a banner. → 5.4.
4. `eject` into a workspace that already has `zee/app/` refuses without `--force`; ejected app runs `pnpm dev` and passes the Phase 0 e2e. → 5.5.
5. A node graph with a cycle or a type mismatch shows an error on the offending node and falls back to the default material. → 5.6.

## Waves
| Wave | Tasks |
|---|---|
| A | 5.1 export pipeline (engine) · 5.3 validate budgets (cli) · 5.4 extension API · 5.6a graph material compiler (engine) |
| B | 5.2 export dialog + `zee-tool export` · 5.5 eject · 5.6b node view UI |
| C | 5.7 skills (`zee-export`, `zee-ui`), README, packaging check · 5.8 e2e acceptance |

### Task 5.1: Export pipeline (engine)
**Files:** `packages/engine/src/export/{exportObject,optimize,formats}.ts` (stage subpath for exporters; `formats.ts` Node-safe), `test/export.test.ts`.
**Interfaces:** `export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply' | 'usdz'`; `EXPORT_FORMATS: { id; label; extension; mime; animation: boolean; materials: boolean }[]`; `exportFileName(id, format)`; `export async function exportRoot(root: Object3D, format, opts: { optimize: 'none' | 'web' | 'max'; animations?: AnimationClip[]; binary?: boolean }): Promise<{ blob: Blob; warnings: string[] }>`; `Stage.exportCurrent(format, opts)` (object or scene; helpers and shells excluded; node materials converted to `MeshStandardMaterial`-equivalent glTF PBR by reading the preset's uniform values — map presets to PBR: toon/clay/pixel → base color + roughness 1, matcap → base color, glass → transmission extension). Optimize `web` = prune + dedup + weld + quantize; `max` = web + meshopt compression (`EXT_meshopt_compression`) + texture resize to 2048.
- [ ] Tests first: `formats.ts` data; round-trip GLB in Node via a GLB produced in a scratch headless page saved as fixture → `NodeIO.readBinary` counts (RF1); warnings texts; implement; verify in headless Chromium (box GLB, character GLB with skin + walk animation re-import counts). Report REFERENCES rows (`@gltf-transform/functions`, `meshoptimizer`).

### Task 5.2: Export dialog and `zee-tool export`
**Files:** `packages/app/src/components/ExportDialog.tsx` + test; App wiring (button beside Render); `packages/app/src/RenderView.tsx` (`?export=` mode reusing the chunked transfer); `packages/cli/src/commands/export.ts` + `index.ts` + tests.
- Dialog: format list with capability notes, optimize segmented (None/Web/Max), include animations switch (GLB/glTF only), warnings list, Download and Save to workspace (`exports/<file>`). CLI: `zee-tool export <id|path> --format <glb|gltf|obj|stl|ply|usdz> [--optimize none|web|max] [--out <file>]`, exit codes as `render`, prints warnings to stderr.
- [ ] Tests first; implement; integration test (skipped without `ZEE_CHROMIUM_PATH`) exports `sample-cube` to GLB and re-reads it with `NodeIO`. Report.

### Task 5.3: Validate budgets
**Files:** `packages/cli/src/commands/validate.ts`, `src/budgets.ts`, tests.
- Triangle counts from GLB files via `@gltf-transform/core` `NodeIO` (sum of index counts / 3 or position counts / 3), primitives and procedural meshes counted by building them with `@zee-tool/engine/mesh`; texture sizes read from PNG/JPEG headers of texture params and GLB images; problems `over budget: <n> triangles (max <m>)`, `texture <path> is <w>×<h> (max <m>)`; flags `--max-tris`, `--max-texture`; `--json` prints `{ ok, problems }`. Shader modules are imported in a Node `vm`-less dry check (syntax only via `node --check`-like `new Function` wrapper is forbidden — use `import()` of a data URL? No: validate only that the file exists and has no `import` statements by a token scan; document it).
- [ ] Tests first; implement; pass. Report.

### Task 5.4: Extension API (`zee.config.ts`)
**Files:** `packages/engine/src/extend/config.ts` (Node-safe types + `defineZeeConfig` + `validateZeeConfig`), `packages/app/src/extend/loadConfig.ts`, plugin change to expose the config module, App wiring (banner, merged presets); template `zee.config.ts` updated with a commented example; tests.
- `defineZeeConfig({ presets?: { materials?: { id; label; base: ShaderPreset; params }[]; render?: RenderPreset[]; video?: VideoPreset[]; lighting?: { id; label; lights: LightDef[] }[] }; budgets?: { maxTriangles?; maxTexture? }; panels?: { id; title; module: string /* *.panel.js exporting a React-free render(el, api) */ }[] })`. Custom material presets appear in the preset bar after built-ins (stored in files as `{ preset: <base>, params }` plus `label` via a `custom:<id>` preset? Ruling: stored as the base preset with params; the bar highlights the custom entry when params match). Render/video presets join the dialog lists under "Workspace". Panels render into a drawer section with a tiny API (`getActive()`, `onChange(cb)`, `save(text)`). Errors → RF3 banner `zee.config.ts: <message>`.
- [ ] Tests first; implement; app tests; manual check. Report.

### Task 5.5: `zee-tool eject` and `init --eject`
**Files:** `packages/cli/src/commands/eject.ts`, `index.ts`, tests; `packages/app/package.json` `files` must include `src`, `index.html`, `vite.config.ts`, `tsconfig*.json`.
- Copies the app package source into `zee/app/` (excluding `node_modules`, `dist*`, tests, e2e), rewrites its `package.json` (name `zee-app`, private, dependency `@zee-tool/engine` pinned to the installed version, devDeps as the app's), writes `zee/app/EJECTED.md` (what changed, how to run, how `zee-tool dev` picks the ejected app: `runDev` uses `zee/app/` when it exists), refuses when `zee/app/` exists unless `--force` (RF4).
- [ ] Tests first (tmp workspace eject, file list, package.json rewrite, refusal); implement; manual: run the ejected app with `pnpm install && pnpm dev` in a tmp dir if network-free install works, else report. Report.

### Task 5.6a: Graph material compiler (engine)
**Files:** `packages/engine/src/schema/material.ts` (add `{ id; graph: ShaderGraph }` variant — coordinate with the object schema version: graph materials are accepted in v3 files, no version bump), `packages/engine/src/shaders/graph/{nodes,compile}.ts`, tests.
- `ShaderGraph = { nodes: { id: string; type: GraphNodeType; params: Record<string, ParamValue>; position: [number, number] }[]; edges: { from: string /* nodeId.output */; to: string /* nodeId.input */ }[]; output: string /* node id of the 'output' node */ }`; node types: `uv`, `time`, `position`, `normal`, `color`, `float`, `vec3`, `texture`, `noise` (`mx_noise_float`), `fresnel`, `mix`, `add`, `multiply`, `subtract`, `step`, `smoothstep`, `sin`, `remap`, `output` (inputs `color`, `roughness`, `metalness`, `emissive`, `opacity`). Compile = topological sort, type check (float/vec2/vec3/color), build TSL nodes, assign to a `MeshStandardNodeMaterial`; cycle/type errors carry the node id (RF5).
- [ ] Tests first (compile simple graphs in Node, cycle detection, type mismatch message `node <id>: input <name> expects <type>, got <type>`); implement; integrate into `createMaterial`. Report.

### Task 5.6b: Node view UI
**Files:** `packages/app/src/nodes/{NodeView,NodeCanvas,NodePalette}.tsx`, tests; Material section gains an **Advanced** toggle that opens the node view in the drawer's expanded mode (drawer widens to 640 px) or a modal canvas; converting a preset to a graph pre-builds an equivalent graph (pbr only; others start from a `color → output` graph).
- Pan/zoom canvas, drag nodes, connect by dragging from output to input ports, delete with Backspace, palette search, live preview through `stage.applyMaterials`, commit per gesture with history; error badges on nodes (RF5).
- [ ] Tests first (graph editing reducer: add node, connect, disconnect, delete cascades edges); implement; manual check. Report.

### Task 5.7: Skills, README and packaging
**Files:** `skills/zee-export/SKILL.md` (+ FBX via Blender recipe), `skills/zee-ui/SKILL.md` (extension API, eject, node graphs), root `README.md` (what it is, quick start with `npx zee-tool init` / `dev`, screenshots from `docs/media/`, feature tour, agent setup for Claude Code/Codex/Cursor, license, credits link), `docs/media/*.png` generated with `zee-tool render`, `LICENSE` (MIT); `scripts/pack-check.mjs`: `pnpm -r build`, `pnpm pack` the cli, engine and app into a tmp dir, install them into a fresh tmp project with `npm install --offline`-compatible local tarballs, run `npx zee-tool init` and `npx zee-tool validate` there.
- [ ] Steps: write; run `node scripts/pack-check.mjs`; report. No publishing (publishing needs the maintainer's explicit go-ahead).

### Task 5.8: Phase 5 e2e acceptance
**Files:** `packages/app/e2e/{export,config,nodes,phase-5-acceptance}.spec.ts`; `packages/cli/test/eject.integration.test.ts`.
- Export GLB/OBJ/STL/PLY/USDZ from the dialog and re-read GLB counts (RF1); a broken `zee.config.ts` shows the banner (RF3); custom render preset from config appears in the dialog; node graph edit changes the render; a cyclic graph shows the node error (RF5).
- [ ] Steps: as earlier acceptance tasks. Report.
