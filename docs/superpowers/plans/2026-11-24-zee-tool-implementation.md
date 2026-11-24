# Zee Tool Implementation Plan (Phases 0–5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Zee Tool from an empty repository to a working toolkit where an agent writes asset files, a human fine-tunes them in a Figma-like UI, and the result exports as images, video, GIF and industry 3D formats.

**Architecture:** pnpm monorepo. `@zee-tool/engine` is a React-free Three.js library (schemas, Stage, presets, rig, exporters) that runs in the browser and under Playwright. `@zee-tool/app` is the UI; its shell is either a Toolcraft product (outcome A) or our own React shell (outcome C), decided by the Phase 0 spike. `zee-tool` is the CLI that creates the `zee/` workspace and runs the dev server, which serves and watches the workspace files and lets the app write back to them. Agents only ever touch files and the CLI.

**Tech Stack:** TypeScript, pnpm workspaces, three (WebGPURenderer + WebGL2 fallback, TSL), zod, Vite, React 19, Base UI, Tailwind 4, Vitest, Playwright, chokidar, @gltf-transform/core, mediabunny, gifenc, three-vrm, three-mesh-bvh, three-bvh-csg.

**Spec:** `docs/superpowers/specs/2026-11-24-zee-tool-design.md` (read it first; this plan argues from it). Credits: `docs/REFERENCES.md`.

## How this plan is layered

Phase 0 fixes every interface the later phases depend on (Object schema, Stage API, workspace protocol, app shell), so its tasks carry full TDD steps. Phases 1–5 are written as tasks with files, interfaces and acceptance tests, not line-by-line steps: their exact names depend on Phase 0's outcome. When a phase starts, expand its tasks into steps in a `docs/superpowers/plans/2026-MM-DD-phase-N-<name>.md` using the same format as Phase 0, then execute.

## Global Constraints

- Code, comments, docs, skills and commit messages in English.
- `packages/engine` must not import React or touch `document`/`window` except through an injected `HTMLCanvasElement`.
- Shaders are TSL node materials only. `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile` are forbidden (grep-enforced by a test).
- Renderer: `WebGPURenderer` from `three/webgpu`; when `navigator.gpu` is absent, construct it with `{ forceWebGL: true }`.
- Canonical mesh format: GLB. Object and Scene files are JSON validated by zod schemas with an integer `version` field; a schema change ships with a migration in the same task.
- Every external library or asset gets a row in `docs/REFERENCES.md` in the task that adds it. Redistributed assets under `assets/base/` are CC0, CC-BY or MIT only, each folder with its own `LICENSE`.
- Dev server port defaults to 3002 (inherited from Toolcraft) and falls back to the next free port.
- Node >= 22, pnpm >= 10, three >= 0.185. Pin exact versions in the root `package.json` `pnpm.overrides` when a library has breaking minors (three, mediabunny).
- Conventional commits: `feat(engine): ...`, `feat(app): ...`, `feat(cli): ...`, `docs: ...`, `test: ...`, `chore: ...`.
- No state lives only in memory: every UI edit is written back to the workspace file within the same user action.

## Review Focus

Inputs the spec implies but no happy-path test exercises; each is pinned to a test in the task named.

1. A malformed `*.object.json` (invalid JSON or schema violation) must show an error state in its inventory row and tab, never a blank app or console-only error. → schema errors in Task 0.3, UI behavior in Task 0.9 `errors.spec.ts`.
2. An object whose `mesh.src` GLB is missing on disk must open its tab with a placeholder and a visible "missing file" message, and recover when the file appears. → `MeshLoadError` in Task 0.5, UI behavior in Task 0.9 `errors.spec.ts`.
3. A browser without WebGPU must render through WebGL2 with the same visual output and the indicator must say which backend is active. → Task 0.9 `backend.spec.ts`.
4. A file edited on disk while the same field is being dragged in the drawer: the disk write wins at the end of the drag and the drawer shows the disk value (last write wins, no silent overwrite of the agent's change). → Task 0.8.
5. Running `zee-tool dev` in a folder with no `zee/` must exit with a message naming `zee-tool init`, exit code 2, not a stack trace. → Task 0.6.

---

# Phase 0 — Foundation

**Done when:** an agent writes `zee/objects/<name>.object.json` referencing a GLB, and the object appears in a viewport tab with camera presets, projection toggle and FPS indicator; the human changes its transform in the drawer and the JSON file on disk updates.

## File structure (Phase 0)

```
package.json                     pnpm workspace root, scripts, overrides
pnpm-workspace.yaml
tsconfig.base.json
vitest.workspace.ts
.github/workflows/ci.yml         pnpm install, test, build, e2e
scripts/make-fixtures.mjs        builds cube.glb with @gltf-transform/core
assets/base/primitives/cube.glb  + LICENSE (CC0, generated by us)
packages/engine/
  package.json  (@zee-tool/engine)
  src/index.ts
  src/schema/object.ts           ObjectFile zod schema v1, parseObjectFile
  src/schema/errors.ts           SchemaError with path + message
  src/workspace/protocol.ts      shared types for dev-server <-> app messages
  src/stage/Stage.ts             Three.js scene/renderer wrapper
  src/stage/cameraPresets.ts
  src/stage/FrameStats.ts
  src/stage/createRenderer.ts    WebGPU/WebGL2 selection
  src/stage/loadMesh.ts          primitive | glb -> Object3D
  test/fixtures/cube.glb         copied by make-fixtures
  test/*.test.ts                 Vitest (node env)
packages/cli/
  package.json  (zee-tool, bin)
  src/index.ts                   arg parsing
  src/commands/init.ts
  src/commands/dev.ts
  src/workspace/paths.ts         resolveWorkspace, listObjectFiles
  src/workspace/template/        files copied by init
  test/*.test.ts
packages/app/
  package.json  (@zee-tool/app)
  vite.config.ts
  src/vite/workspacePlugin.ts    serves /__zee/*, watches, write-back
  src/workspace/client.ts        fetch index/file, subscribe to changes, save
  src/components/Viewport.tsx
  src/components/Inventory.tsx
  src/components/TabStrip.tsx
  src/components/Drawer.tsx
  src/components/TransformSection.tsx
  src/App.tsx
  e2e/*.spec.ts                  Playwright
skills/zee-object/SKILL.md
docs/superpowers/spikes/2026-MM-DD-toolcraft-fit.md
```

If the spike selects outcome A, `packages/app` is instead the Toolcraft starter with the product files listed in Task 0.7-A; the engine, CLI and vite plugin tasks are unchanged.

---

### Task 0.1: Toolcraft fit spike (throwaway, time-boxed to 2 days)

**Files:**
- Create outside the repo: `<scratch>/toolcraft-fit/` via `npx @pixel-point/toolcraft create`
- Create: `docs/superpowers/spikes/2026-MM-DD-toolcraft-fit.md`

**Interfaces:**
- Produces: a written decision `outcome: A | C` that selects which Task 0.7 variant the rest of Phase 0 follows.

- [ ] **Step 1: Generate the starter** in the scratch directory with `npx --yes @pixel-point/toolcraft create --yes`, run `pnpm install && pnpm dev`, confirm it serves on 3002.

- [ ] **Step 2: Viewport test.** Replace the product's `scene.canvasContent` with a component that mounts a three `WebGPURenderer` (fallback WebGL) rendering a spinning cube with `OrbitControls`. Record: does orbit work without fighting the runtime's pan/zoom? Does `useToolcraftProductSceneFrame()` give a usable rect? Does the runtime's `rasterFrameRenderer` accept a frame drawn from our renderer?

- [ ] **Step 3: Inventory and tabs test.** Model "objects in the workspace" as a `sourceCollection` control and "open tabs" as a collection with `controls.selectCollectionItem`. Record: can the user see a list of 10 items on the left and switch between 3 open items with only schema controls? Is the result recognizable as Figma-like without editing `src/toolcraft/**`?

- [ ] **Step 4: Drawer test.** Declare a Transform section (`vector` controls for position/rotation/scale) in `base.panels.controls.sections`. Record: does the panel sit on the right, and can a value change call out to our code (so we can write to a file)?

- [ ] **Step 5: File sync test.** Add a Vite plugin to the starter that serves `/__zee/objects.json` and emits an HMR event on change. Record: does the integrity check (`check-toolcraft-integrity`) still pass with a product-side Vite plugin? Can product code update a control value from an external event?

- [ ] **Step 6: Write the spike doc** with one table (criterion, result, evidence) and the decision using these rules: outcome **A** if Steps 2, 4 and 5 all pass and Step 3 is judged acceptable by the maintainer; outcome **C** otherwise. List what to reuse from Toolcraft in either case (visual tokens, control components under their MIT license, the mediabunny export approach).

- [ ] **Step 7: Commit the spike doc only**

```bash
git add docs/superpowers/spikes/
git commit -m "docs: record Toolcraft fit spike and shell decision"
```

---

### Task 0.2: Monorepo scaffold and fixtures

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.workspace.ts`, `.github/workflows/ci.yml`
- Create: `packages/engine/package.json`, `packages/engine/tsconfig.json`, `packages/engine/src/index.ts`
- Create: `packages/cli/package.json`, `packages/cli/tsconfig.json`, `packages/cli/src/index.ts`
- Create: `packages/app/package.json`, `packages/app/tsconfig.json`
- Create: `scripts/make-fixtures.mjs`, `assets/base/primitives/LICENSE`
- Modify: `CLAUDE.md` Commands section (replace "planned" with the real scripts)

**Interfaces:**
- Produces: root scripts `pnpm dev`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm typecheck`, `pnpm fixtures`; package names `@zee-tool/engine`, `@zee-tool/app`, `zee-tool`; path alias none (packages import each other by name via workspace protocol).

- [ ] **Step 1: Write the failing test** `packages/engine/test/fixtures.test.ts`:

```ts
import { readFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { test, expect } from 'vitest'

test('cube.glb fixture is a valid GLB with one mesh of 24 vertices', async () => {
  const io = new NodeIO()
  const doc = await io.readBinary(new Uint8Array(await readFile(new URL('./fixtures/cube.glb', import.meta.url))))
  const meshes = doc.getRoot().listMeshes()
  expect(meshes).toHaveLength(1)
  expect(meshes[0].listPrimitives()[0].getAttribute('POSITION')?.getCount()).toBe(24)
})
```

- [ ] **Step 2: Run it to verify it fails** — `pnpm --filter @zee-tool/engine test` → FAIL (no fixture, no deps).

- [ ] **Step 3: Scaffold the workspace.** Root `package.json` with `"private": true`, `packageManager: "pnpm@10"`, `engines.node: ">=22"`, scripts: `dev` → `pnpm --filter zee-tool exec zee-tool dev --workspace ./examples/workspace` (examples workspace created in Task 0.6), `test` → `vitest run`, `test:e2e` → `pnpm --filter @zee-tool/app test:e2e`, `build` → `pnpm -r build`, `typecheck` → `tsc -b`, `fixtures` → `node scripts/make-fixtures.mjs`. `pnpm.overrides` pins `three` to one exact version. `pnpm-workspace.yaml`: `packages/*`. `tsconfig.base.json`: `strict`, `module: ESNext`, `moduleResolution: Bundler`, `target: ES2022`, `lib: [ES2022, DOM]`. Engine and CLI build with `tsc` to `dist/` (`"exports": { ".": "./dist/index.js" }` plus `"types"`); app builds with Vite.

- [ ] **Step 4: Write `scripts/make-fixtures.mjs`** using `@gltf-transform/core` `Document`: one buffer, a `box` primitive with 24 positions (4 per face), 24 normals, 36 indices, one mesh, one node, one scene; write with `new NodeIO().writeBinary(doc)` to `packages/engine/test/fixtures/cube.glb` and `assets/base/primitives/cube.glb`. `assets/base/primitives/LICENSE`: CC0 1.0 text with a line "Generated by Zee Tool scripts/make-fixtures.mjs".

- [ ] **Step 5: Run `pnpm install && pnpm fixtures && pnpm --filter @zee-tool/engine test`** → PASS.

- [ ] **Step 6: Add `.github/workflows/ci.yml`**: ubuntu, Node 22, `pnpm/action-setup`, `pnpm install --frozen-lockfile`, `pnpm fixtures`, `pnpm typecheck`, `pnpm test`, `pnpm build`, then `pnpm exec playwright install --with-deps chromium` and `pnpm test:e2e` (e2e job may be allowed to fail until Task 0.9 lands; remove `continue-on-error` in 0.9).

- [ ] **Step 7: Update `CLAUDE.md` Commands** to the real scripts and remove the "planned" sentence. Add `docs/REFERENCES.md` rows for zod, chokidar, Vite, React, Base UI, Tailwind, Vitest, Playwright if missing (@gltf-transform and three already present).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold pnpm monorepo with engine, cli, app and GLB fixture"
```

---

### Task 0.3: ObjectFile schema v1

**Files:**
- Create: `packages/engine/src/schema/object.ts`, `packages/engine/src/schema/errors.ts`
- Test: `packages/engine/test/schema-object.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const OBJECT_FILE_SUFFIX = '.object.json'
  export type Vec3 = [number, number, number]
  export type MeshSource =
    | { kind: 'primitive'; primitive: 'box' | 'sphere' | 'cylinder' | 'plane' | 'torus'; size?: Vec3; segments?: number }
    | { kind: 'glb'; src: string }            // path relative to the object file
  export interface ObjectFile {
    version: 1
    id: string                                // kebab-case, matches /^[a-z0-9][a-z0-9-]*$/
    name: string
    mesh: MeshSource
    transform: { position: Vec3; rotation: Vec3 /* degrees */; scale: Vec3 }
    materials: unknown[]                      // reserved, Phase 1 (default [])
    rig: null                                 // reserved, Phase 3
    deformers: unknown[]                      // reserved, Phase 3 (default [])
    animations: unknown[]                     // reserved, Phase 3 (default [])
  }
  export class SchemaError extends Error { readonly path: string; readonly issues: { path: string; message: string }[] }
  export function parseObjectFile(json: unknown, filePath: string): ObjectFile   // throws SchemaError
  export function serializeObjectFile(file: ObjectFile): string                  // 2-space JSON, trailing newline, key order as in the type
  export function defaultObjectFile(id: string, name: string, mesh: MeshSource): ObjectFile
  ```

- [ ] **Step 1: Write failing tests** in `schema-object.test.ts`:
  - `parses a minimal primitive object and fills defaults` → `transform` is identity (`[0,0,0]`, `[0,0,0]`, `[1,1,1]`), reserved arrays are `[]`, `rig` is `null`.
  - `parses a glb object` with `mesh: { kind: 'glb', src: './hero.glb' }`.
  - `rejects version 2 with a SchemaError whose issues[0].path is "version"`.
  - `rejects id "Hero Mesh" (spaces, uppercase)`.
  - `rejects rotation with 2 components`.
  - `serializeObjectFile round-trips through parseObjectFile and ends with a newline`.
  - `SchemaError.path equals the filePath passed to parseObjectFile`.

- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine test schema-object` → FAIL.

- [ ] **Step 3: Implement with zod** in `object.ts`; `SchemaError` wraps `ZodError.issues` mapping `issue.path.join('.')`. Export everything from `src/index.ts`.

- [ ] **Step 4: Run tests** → PASS. **Step 5: Commit** `feat(engine): add ObjectFile schema v1`.

---

### Task 0.4: Workspace protocol and CLI workspace discovery

**Files:**
- Create: `packages/engine/src/workspace/protocol.ts`
- Create: `packages/cli/src/workspace/paths.ts`
- Test: `packages/cli/test/paths.test.ts`

**Interfaces:**
- Produces (engine, shared by server and app):
  ```ts
  export interface ObjectIndexEntry { path: string /* 'objects/hero.object.json' */; id: string | null; name: string | null; error: string | null }
  export interface WorkspaceIndex { objects: ObjectIndexEntry[] }
  export type WorkspaceEvent =
    | { type: 'object-changed'; path: string }
    | { type: 'object-removed'; path: string }
    | { type: 'index-changed' }
  export const ZEE_HTTP_PREFIX = '/__zee'          // GET /__zee/index, GET|PUT /__zee/file/<path>, GET /__zee/asset/<path>
  export const ZEE_HMR_EVENT = 'zee:workspace'     // payload: WorkspaceEvent
  export interface WorkspacePaths { root: string /* abs path of zee/ */; objects: string; scenes: string; shaders: string; presets: string; renders: string; skills: string; config: string }
  // WorkspacePaths lives in engine (types only) so that app's Vite plugin and cli both import it without a cli <-> app cycle.
  // Dependency direction: cli -> app (for runDev) -> engine; app exposes a Node-only entry "@zee-tool/app/vite" for the plugin.
  ```
- Produces (cli):
  ```ts
  export class WorkspaceNotFoundError extends Error {}
  export function resolveWorkspace(cwd: string, explicit?: string): WorkspacePaths   // explicit path, else <cwd>/zee, else walk up to git root; throws WorkspaceNotFoundError
  export async function buildIndex(ws: WorkspacePaths): Promise<WorkspaceIndex>       // reads every *.object.json, fills id/name or error via parseObjectFile
  ```

- [ ] **Step 1: Write failing tests** (use `tmpdir` fixtures):
  - `resolveWorkspace finds <cwd>/zee`.
  - `resolveWorkspace walks up two directories to find zee/`.
  - `resolveWorkspace throws WorkspaceNotFoundError when none exists`.
  - `buildIndex lists two valid objects sorted by path and one invalid with error text containing "version"`.

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(cli): resolve workspace and build object index`.

---

### Task 0.5: Stage (engine): renderer, camera presets, mesh loading, frame stats

**Files:**
- Create: `packages/engine/src/stage/createRenderer.ts`, `cameraPresets.ts`, `FrameStats.ts`, `loadMesh.ts`, `Stage.ts`
- Test: `packages/engine/test/cameraPresets.test.ts`, `packages/engine/test/FrameStats.test.ts`, `packages/engine/test/no-shadermaterial.test.ts`
- Browser-level tests live in Task 0.9 (Playwright), because WebGPU/WebGL need a real browser.

**Interfaces:**
- Produces:
  ```ts
  export type CameraPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso'
  export const CAMERA_PRESETS: Record<CameraPreset, { direction: Vec3; up: Vec3 }>   // unit direction from target to camera
  export type Projection = 'perspective' | 'orthographic'
  export type Backend = 'webgpu' | 'webgl2'
  export class FrameStats { push(frameMs: number): void; get fps(): number; get frameMs(): number /* rolling 60-frame mean */ }
  export async function createRenderer(canvas: HTMLCanvasElement): Promise<{ renderer: WebGPURenderer; backend: Backend }>
  export async function loadMesh(source: MeshSource, baseUrl: string): Promise<Object3D>   // primitives via three geometries; glb via GLTFLoader; throws MeshLoadError { src }
  export interface StageOptions { canvas: HTMLCanvasElement; background?: number /* default 0x1e1e1e */ }
  export class Stage {
    static async create(opts: StageOptions): Promise<Stage>
    readonly backend: Backend
    readonly stats: FrameStats
    setObject(file: ObjectFile, baseUrl: string): Promise<void>     // replaces current object; applies transform; frames camera on bounds
    applyTransform(t: ObjectFile['transform']): void                 // cheap path for drawer edits, no reload
    setCameraPreset(preset: CameraPreset): void
    setProjection(p: Projection): void
    start(): void; stop(): void; resize(width: number, height: number): void
    dispose(): void
  }
  ```
- Consumes: `ObjectFile`, `MeshSource`, `Vec3` from Task 0.3.

- [ ] **Step 1: Write failing unit tests**: `CAMERA_PRESETS.front.direction` is `[0,0,1]`, `top.up` is `[0,0,-1]`, every direction has length 1 (±1e-6); `FrameStats` with 60 pushes of 16.67 ms reports `fps` ≈ 60 and uses only the last 60 samples; `no-shadermaterial.test.ts` greps `packages/engine/src/**/*.ts` and fails if `ShaderMaterial`, `RawShaderMaterial` or `onBeforeCompile` appear.

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** `createRenderer`: `import { WebGPURenderer } from 'three/webgpu'`; `forceWebGL: !('gpu' in navigator)`; `await renderer.init()`; `backend` from the flag. `Stage`: `Scene`, `PerspectiveCamera` and `OrthographicCamera` kept in sync on the same orbit (`OrbitControls` from `three/addons`), `GridHelper`, `HemisphereLight` + `DirectionalLight`; render loop with `requestAnimationFrame` only while started, pushing frame time into `stats`. `loadMesh` builds primitives with `MeshStandardNodeMaterial` from `three/webgpu`.

- [ ] **Step 4: Run** → PASS; `pnpm typecheck` clean. **Step 5: Commit** `feat(engine): add Stage with renderer fallback, camera presets and mesh loading`.

---

### Task 0.6: CLI `init` and `dev`

**Files:**
- Create: `packages/cli/src/commands/init.ts`, `packages/cli/src/commands/dev.ts`, `packages/cli/src/index.ts`, `packages/cli/bin/zee-tool.mjs`
- Create: `packages/cli/src/workspace/template/` → `zee.config.ts`, `objects/sample-cube.object.json`, `objects/sample-cube.glb` (copy of fixture), `scenes/.gitkeep`, `shaders/.gitkeep`, `presets/.gitkeep`, `renders/.gitignore` (`*`), `skills/README.md`
- Create: `examples/workspace/` by running init in CI-free form (committed, used by `pnpm dev`)
- Test: `packages/cli/test/init.test.ts`, `packages/cli/test/dev-args.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface InitOptions { cwd: string; eject?: boolean /* Phase 5 */ ; force?: boolean }
  export async function runInit(opts: InitOptions): Promise<WorkspacePaths>   // refuses if zee/ exists unless force
  export interface DevOptions { cwd: string; workspace?: string; port?: number /* default 3002 */; open?: boolean }
  export async function runDev(opts: DevOptions): Promise<{ url: string; close(): Promise<void> }>   // starts Vite (createServer) with the app root and the workspace plugin from Task 0.7
  export function parseArgs(argv: string[]): { command: 'init' | 'dev' | 'help'; options: Record<string, string | boolean> }
  ```
- Exit codes: `0` ok, `1` unexpected error, `2` usage/workspace error (prints "No zee/ workspace found. Run `npx zee-tool init` first.").

- [ ] **Step 1: Write failing tests**: `runInit` creates the seven entries listed above and the sample object parses with `parseObjectFile`; `runInit` on an existing `zee/` throws unless `force`; `parseArgs(['dev','--port','4000'])` → port `'4000'`; `parseArgs([])` → `help`; running the bin via `execa` in an empty tmpdir with `dev` exits `2` with the message above (Review Focus 5).

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (`node:util` `parseArgs`, `fs.cp` for the template; `dev` resolves the app package root via `import.meta.resolve('@zee-tool/app/package.json')` and calls Vite's `createServer` with `configFile` of the app plus `plugins: [workspacePlugin(ws)]`, `server.port` with `strictPort: false`). **Step 4: Run** → PASS. **Step 5: Commit** `feat(cli): add init and dev commands`.

---

### Task 0.7: Workspace Vite plugin and app client

**Files:**
- Create: `packages/app/src/vite/workspacePlugin.ts`, `packages/app/src/workspace/client.ts`, `packages/app/vite.config.ts`
- Test: `packages/app/test/workspacePlugin.test.ts` (Vitest, uses Vite `createServer` on a tmp workspace and `fetch`)

**Interfaces:**
- Produces (plugin): `workspacePlugin(ws: WorkspacePaths): Plugin` serving `GET /__zee/index` → `WorkspaceIndex`; `GET /__zee/file/<rel>` → raw file (404 if outside `ws.root` after `path.resolve` check); `PUT /__zee/file/<rel>` with body → atomic write (`tmp` + `rename`), 400 on path traversal, 422 if the body does not pass `parseObjectFile` for `*.object.json`; chokidar on `ws.root` sending `ZEE_HMR_EVENT` with `WorkspaceEvent` over `server.ws.send`.
- Produces (client):
  ```ts
  export async function fetchIndex(): Promise<WorkspaceIndex>
  export async function fetchObject(path: string): Promise<ObjectFile>        // throws SchemaError or NotFoundError
  export async function saveObject(path: string, file: ObjectFile): Promise<void>
  export function assetUrl(objectPath: string, rel: string): string          // -> /__zee/asset/<dir>/<rel>
  export function subscribe(cb: (e: WorkspaceEvent) => void): () => void      // import.meta.hot.on(ZEE_HMR_EVENT)
  ```

- [ ] **Step 1: Write failing tests**: index returns the two objects of a tmp workspace; `GET` of a traversal path `../package.json` → 404; `PUT` of invalid JSON → 422 and file untouched; `PUT` valid → file content equals `serializeObjectFile` output; writing a new file on disk delivers an `object-changed` event within 500 ms (listen on the Vite ws).

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** `feat(app): serve, watch and write back workspace files`.

---

### Task 0.8: App shell — Viewport, Inventory, Tabs, Drawer (outcome C)

Skip to Task 0.8-A if the spike chose outcome A.

**Files:**
- Create: `packages/app/src/App.tsx`, `src/main.tsx`, `index.html`, `src/styles.css` (Tailwind import + tokens)
- Create: `src/components/Viewport.tsx`, `Inventory.tsx`, `TabStrip.tsx`, `Drawer.tsx`, `TransformSection.tsx`, `StatusBadge.tsx`
- Create: `src/state/tabs.ts` (open tabs, active tab; plain React state + context, no library)
- Test: unit tests with Vitest + Testing Library for `TabStrip` (keyboard: ArrowLeft/Right, Cmd/Ctrl+W closes) and `TransformSection` (number fields commit on blur/Enter, drag-to-scrub with Shift ×10, Alt ×0.1)

**Interfaces:**
- Consumes: `Stage` (0.5), client (0.7).
- Produces: layout contract used by every later phase: `<App>` = `<Inventory>` (left, 240 px, resizable 200–400) | `<main>` with `<TabStrip>` above `<Viewport>` | `<Drawer>` (right, 320 px) with `sections: DrawerSection[]` where `DrawerSection = { id: string; title: string; render(): ReactNode }`. `Viewport` owns one `Stage` per tab; inactive tabs call `stage.stop()` immediately and `stage.dispose()` after 60 s; FPS/frame-ms and `backend` are shown in a `StatusBadge` at the viewport's bottom-left at all times.
- Behavior pinned by tests: `TransformSection` edits call `stage.applyTransform` on every change and `saveObject` once per gesture (on pointer up / blur / Enter); when a `object-changed` event arrives during a gesture, the drawer re-reads the file at gesture end and shows the disk value (Review Focus 4).

- [ ] **Step 1: Write failing component tests** for `TabStrip` and `TransformSection` as described.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app test` → FAIL.
- [ ] **Step 3: Implement components** with Base UI primitives (`Tabs`, `NumberField`, `Separator`, `Tooltip`) styled with Tailwind; every control has hover, focus-visible, active, disabled and error states; keyboard: `1`–`7` camera presets in `CAMERA_PRESETS` order (front, back, left, right, top, bottom, iso), `O` toggles projection, `Cmd/Ctrl+W` closes tab, `Cmd/Ctrl+Z` is reserved for Task 1.9.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(app): add Figma-like shell with viewport, inventory, tabs and transform drawer`.

### Task 0.8-A: App shell as a Toolcraft product (outcome A)

**Files:**
- Create: `packages/app/` from `npx @pixel-point/toolcraft create` (keep `AGENTS.md`, `docs/toolcraft/`, `src/toolcraft/` untouched; add `NOTICE` entry in `docs/REFERENCES.md`)
- Create: `src/app/zee/ZeeCanvas.tsx` (mounts `Stage` inside `scene.canvasContent`), `src/app/zee/schema.ts` (`defineToolcraft` sections: `inventory` as `sourceCollection`, `tabs` as collection, `transform` with `vector` controls, `camera` with `segmented` presets and `switch` projection), `src/app/zee/sync.ts` (maps `WorkspaceEvent` to control values and control changes to `saveObject`)
- Modify: `vite.config.ts` to add `workspacePlugin`

**Interfaces:** same client (0.7) and Stage (0.5). The Toolcraft `rasterFrameRenderer` is implemented by rendering the Stage once into the provided canvas; `toolbar.history: true` provides undo.

- [ ] Steps: port the spike's working pieces; pass `pnpm test` of the starter (write the worklog entry it requires); pass Task 0.9's e2e; commit `feat(app): ship Zee as a Toolcraft product`.

---

### Task 0.9: End-to-end acceptance (Playwright)

**Files:**
- Create: `packages/app/playwright.config.ts`, `packages/app/e2e/helpers/workspace.ts` (creates tmp workspace with `runInit`, starts `runDev` on a free port), `e2e/object-appears.spec.ts`, `e2e/errors.spec.ts`, `e2e/backend.spec.ts`
- Modify: `.github/workflows/ci.yml` remove `continue-on-error` for e2e.

- [ ] **Step 1: Write `object-appears.spec.ts`**: start dev; write `objects/hero.object.json` pointing to `./hero.glb` (copy of cube fixture); expect inventory row "Hero" within 2 s; click → tab "Hero" active; viewport canvas screenshot has > 5 % pixels differing from background color; `StatusBadge` text matches `/\d+ fps/`; press `5` (`top`) and assert the screenshot changes; edit position X to `2` in the drawer, press Enter, read the file from disk and expect `transform.position[0] === 2`.
- [ ] **Step 2: Write `errors.spec.ts`**: write `objects/broken.object.json` with `{"version": 2}` → inventory row shows an error icon and tooltip containing "version" (Review Focus 1); write `objects/ghost.object.json` with `mesh.src: './missing.glb'` → tab opens with placeholder and text "Missing file: missing.glb"; then copy the cube to `missing.glb` and expect the placeholder to disappear within 2 s (Review Focus 2).
- [ ] **Step 3: Write `backend.spec.ts`**: run Chromium once with default args and once with `--disable-features=WebGPU`; `StatusBadge` shows `webgpu` or `webgl2` accordingly and the viewport screenshot in both differs from background by > 5 % (Review Focus 3).
- [ ] **Step 4: Run `pnpm test:e2e`** → PASS locally and in CI. **Step 5: Commit** `test(app): add Phase 0 acceptance e2e`.

---

### Task 0.10: `zee-object` skill and docs refresh

**Files:**
- Create: `skills/zee-object/SKILL.md` (frontmatter `name: zee-object`, `description: Create or edit Zee Tool object files (*.object.json) and their GLB meshes`), `skills/zee-object/references/object-schema.md` (generated from the zod schema by `scripts/gen-schema-docs.mjs`), `skills/README.md` (how to install skills into Claude Code, Codex, Cursor)
- Modify: `packages/cli/src/workspace/template/skills/` → copies `skills/zee-object` on init
- Modify: `CLAUDE.md` (layout now real), `docs/REFERENCES.md`

- [ ] Steps: write the skill (workflow: find workspace → copy or generate GLB → write object file → run `zee-tool validate` (stub until Phase 5: parse only) → confirm in UI); add a Vitest test that `references/object-schema.md` is up to date with the schema (regenerate and diff); commit `docs: add zee-object skill and refresh CLAUDE.md`.

---

# Phase 1 — Shaders and image render

**Done when:** a toon-shaded object is rendered to a 1080×1080 PNG from both the CLI and the UI, the drawer shows a preset bar with live parameters, undo works across drawer edits, and a procedural CSG object renders.

| Task | Files | Interfaces produced | Acceptance |
|---|---|---|---|
| 1.1 Material schema v2 + migration | `engine/src/schema/object.ts`, `schema/migrations/1-to-2.ts` | `MaterialSpec = { id; preset: 'pbr' \| 'toon' \| 'pixel' \| 'matcap' \| 'clay' \| 'glass'; params: Record<string, number \| string \| Vec3> } \| { id; module: string /* ./shaders/x.tsl.ts */ }`; `ObjectFile.version: 2`; `materials` default `[{ id:'default', preset:'pbr', params:{} }]` | v1 files load and re-save as v2; invalid preset name → SchemaError |
| 1.2 TSL preset library | `engine/src/shaders/presets/{pbr,toon,pixel,matcap,clay,glass}.ts`, `shaders/registry.ts` | `createMaterial(spec: MaterialSpec, ctx: { assetUrl }): Promise<NodeMaterial>`; `PRESET_PARAMS[preset]: ParamDef[]` (`{ key, label, type: 'number' \| 'color' \| 'texture', min, max, step, default }`) | Playwright snapshot per preset on the cube fixture, tolerance 0.5 %; grep test still forbids ShaderMaterial |
| 1.3 Custom TSL modules | `engine/src/shaders/loadModule.ts`, `app/src/vite/workspacePlugin.ts` (serve TS modules via Vite transform) | `loadShaderModule(url): Promise<{ create(params): NodeMaterial; params: ParamDef[] }>` | A `zee/shaders/stripes.tsl.ts` in the example workspace renders and hot-reloads on edit |
| 1.4 Shader drawer section (simple mode) | `app/src/components/MaterialSection.tsx`, `ParamField.tsx` | `DrawerSection` for materials: preset segmented control + generated fields from `PRESET_PARAMS`; writes `materials[i]` back per gesture | e2e: switch cube to toon, outline width slider changes the screenshot and the file |
| 1.5 Render presets + `renderImage` | `engine/src/render/presets.ts`, `render/renderImage.ts`, `assets/presets/render/*.json` | `RenderPreset = { id; label; width; height; format: 'png' \| 'webp' \| 'jpg'; quality?; transparent: boolean; supersample: 1 \| 2 \| 4 }`; built-ins: `instagram-post` 1080², `instagram-story` 1080×1920, `x-post` 1600×900, `linkedin` 1200×627, `appstore-6.9` 1320×2868, `hd` 1920×1080, `uhd` 3840×2160; `renderImage(stage, preset): Promise<Blob>` renders to an offscreen target at `width*supersample` and downsamples | unit: output dimensions and format; snapshot: transparent PNG has alpha 0 at a corner |
| 1.6 `zee-tool render` (headless) | `cli/src/commands/render.ts`, `cli/src/headless/browser.ts` | `runRender({ target: string /* object or scene path */; preset: string; out?: string }): Promise<string /* file */>` using Playwright Chromium against a headless app route `/render?object=…&preset=…` that resolves when `window.__zeeRenderDone` is set | CLI produces `zee/renders/<id>-<preset>.png` of the right size in CI |
| 1.7 Render dialog (UI) | `app/src/components/RenderDialog.tsx` | preset select, resolution/format/transparent/supersample fields, progress + cancel, download | e2e: dialog downloads a 1080² PNG |
| 1.8 Skills `zee-shader`, `zee-render` | `skills/zee-shader/SKILL.md`, `skills/zee-render/SKILL.md` | — | skill docs test (schema docs up to date) |
| 1.9 Undo/redo over file patches | `app/src/state/history.ts`, `app/src/workspace/client.ts` (extend) | `History { push(entry: { path; before: string; after: string }); undo(); redo(); canUndo; canRedo }`; every `saveObject`/`saveScene` goes through `history.push`; `Cmd/Ctrl+Z` / `Shift+Cmd/Ctrl+Z`; an external `object-changed` event for a path clears that path's redo stack and records the disk version as `before` | unit: 3 edits, undo twice, redo once → file content matches; e2e: undo after a drawer edit restores the file on disk |
| 1.10 Procedural mesh sources and CSG | `engine/src/schema/object.ts` (extend `MeshSource`), `engine/src/mesh/{ops,csg}.ts`, `skills/zee-mesh/SKILL.md` | `MeshSource \| { kind: 'procedural'; ops: MeshOp[] }` with `MeshOp = { op: 'primitive'; … } \| { op: 'union' \| 'subtract' \| 'intersect'; a: MeshOp; b: MeshOp } \| { op: 'transform'; of: MeshOp; transform } \| { op: 'extrude'; profile: Vec2[]; depth }`; `buildProcedural(ops): BufferGeometry` with three-bvh-csg, `isWatertight(geometry): boolean` check that flags non-manifold results in `warnings` (Manifold fallback is a Phase 5 option) | unit: box minus sphere has fewer than box ∪ sphere vertices and is watertight; snapshot of a toon-shaded CSG result |

# Phase 2 — Scenes, lighting, timeline, video and GIF

**Done when:** a looping scene with two objects is exported to MP4 and GIF with a social preset from the UI and the CLI.

| Task | Files | Interfaces produced | Acceptance |
|---|---|---|---|
| 2.1 SceneFile schema v1 | `engine/src/schema/scene.ts` | `SceneFile = { version: 1; id; name; instances: { id; object: string /* path */; transform; overrides?: { materials? } }[]; cameras: { id; preset?: CameraPreset; projection; fov?; position?; target? }[]; activeCamera: string; lighting: LightingSpec; environment: { hdri?: string; intensity: number; background: 'hdri' \| 'color' \| 'transparent'; color? }; post: PostSpec; render: { preset: string; duration: number /* s */; fps: 24 \| 30 \| 60; loop: boolean }; timeline: TimelineSpec }` | parse/serialize tests, unknown instance object path → error entry (not throw) |
| 2.2 Lighting presets + HDRI assets | `engine/src/lighting/presets.ts`, `scripts/fetch-assets.mjs` (Poly Haven API, 4 studio HDRIs at 2K + LICENSE), `assets/base/hdri/` | `LightingSpec = { preset: 'three-point' \| 'softbox' \| 'rim' \| 'hdri-studio' \| 'outdoor' \| 'custom'; lights: LightSpec[] }`; `applyLighting(scene, spec, env)` | snapshot per preset; REFERENCES rows for each HDRI |
| 2.3 Stage: multi-object + scene mode | `engine/src/stage/Stage.ts` (extend), `stage/SceneGraph.ts` | `stage.setScene(file: SceneFile, baseUrl)`, `stage.select(instanceId)`, selection outline, gizmo (TransformControls) writing back transforms | e2e: drag gizmo changes the scene file |
| 2.4 Timeline engine | `engine/src/anim/Timeline.ts` | `Timeline { duration; fps; loop; time; play(); pause(); seek(t); onTick(cb) }`; `TimelineSpec = { tracks: Track[] }` with `Track = { target: 'instance:<id>.transform.position' \| 'camera:<id>.position' \| …; keys: { t; value; ease }[] }` | unit: interpolation and loop wrap; deterministic `seek` |
| 2.5 Video and GIF export | `engine/src/render/renderVideo.ts`, `render/renderGif.ts`, `assets/presets/render/video/*.json` | `VideoPreset = RenderPreset & { fps; duration?; codec: 'h264' \| 'vp9' \| 'av1'; bitrateMbps }`; built-ins `reel-1080x1920-30`, `x-video-1280x720-30`, `hd-1080p-60`, `uhd-2160p-30`, `master-1080p-50mbps`; `renderVideo(stage, timeline, preset, onProgress): Promise<Blob>` via mediabunny `CanvasSource` stepping the timeline deterministically; `renderGif(stage, timeline, { width; fps: 12 \| 15 \| 24; colors: 256 }, onProgress)` via gifenc | unit: frame count = duration × fps; MP4 opens in Chromium `<video>`; GIF has N frames |
| 2.6 Scene UI | `app/src/components/{SceneInventory,LightingSection,EnvironmentSection,CameraSection,TimelinePanel}.tsx` | timeline panel appears when the selection has tracks; scrubbing seeks the stage | e2e: export reel from the dialog |
| 2.7 CLI render for scenes/video | `cli/src/commands/render.ts` (extend) | `--preset reel-1080x1920-30` produces MP4; `--gif` produces GIF | CI artifact check |
| 2.8 Skill `zee-scene` | `skills/zee-scene/SKILL.md` | — | docs test |
| 2.9 Post-processing (node pipeline) | `engine/src/post/pipeline.ts`, `post/effects/{bloom,vignette,outline,colorGrade,pixelate}.ts` | `PostSpec = { effects: ({ kind: 'bloom'; strength; threshold } \| { kind: 'vignette'; amount } \| { kind: 'outline'; width; color } \| { kind: 'colorGrade'; exposure; contrast; saturation } \| { kind: 'pixelate'; size })[] }`; `applyPost(stage, spec)` built on three's node-based `RenderPipeline`/`PostProcessing` (no pmndrs/postprocessing) | snapshot per effect on the cube; grep test extended to forbid `postprocessing` imports from pmndrs |

# Phase 3 — Rigs, deformers, animation and loops

**Done when:** a Quaternius base runs a retargeted walk loop inside a scene, and an object with a lattice deformer bends in the viewport.

| Task | Files | Interfaces produced | Acceptance |
|---|---|---|---|
| 3.1 Base asset fetch (CC0) | `scripts/fetch-assets.mjs` (extend), `assets/base/characters/{quaternius,kaykit}/`, `assets/base/animations/{quaternius-ual,kaykit}/` + LICENSE each | manifest `assets/base/manifest.json` `{ id; source; license; files[] }` | REFERENCES rows updated with verified = yes |
| 3.2 Rig schema + humanoid map | `engine/src/schema/object.ts` v3 + migration, `engine/src/rig/humanoid.ts` | `RigSpec = { kind: 'skeleton'; humanoid: Partial<Record<VrmBoneName, string /* node name */>> \| null }`; `detectHumanoid(skeleton): RigSpec['humanoid']` (name heuristics for Quaternius, KayKit, Mixamo-style names) | unit on the two base fixtures |
| 3.3 Retarget | `engine/src/rig/retarget.ts` | `retargetClip(clip, sourceRig, targetRig): AnimationClip` built on `SkeletonUtils.retargetClip` with rest-pose alignment fixes; cache key `sha1(source+target+clip)` | snapshot: walk loop frame 12 on Quaternius vs KayKit within tolerance; feet not inverted (toe y > heel y test) |
| 3.4 Deformers | `engine/src/deform/{lattice,blendShapes,bendTwist}.ts` | `DeformerSpec = { kind: 'lattice'; resolution: [number,number,number]; points: Vec3[] } \| { kind: 'blendshape'; weights: Record<string, number> } \| { kind: 'bend'; axis; angle } \| { kind: 'twist'; axis; angle }`; `applyDeformers(mesh, specs)` on CPU (BufferAttribute update) | unit: lattice identity leaves positions unchanged; bend 90° moves tip |
| 3.5 Animations and loops on objects | `engine/src/anim/clips.ts`, schema `animations: { id; source: 'glb' \| 'file'; clip: string; loop: boolean; speed: number }[]` | `stage.playObjectAnimation(id)`; scene `TimelineSpec` gains `clipTracks: { instance; animation; offset; loop }[]` | e2e: scene with two characters looping different clips |
| 3.6 UI | `app/src/components/{RigSection,DeformerSection,AnimationSection}.tsx` | — | e2e: toggle loop, change speed, file updates |
| 3.7 Skills `zee-rig`, `zee-animate` | `skills/…` | — | docs test |

# Phase 4 — Character generator

**Done when:** a designer creates a stylized character from sliders and renders a turntable video.

| Task | Files | Interfaces produced | Acceptance |
|---|---|---|---|
| 4.1 CharacterFile schema | `engine/src/schema/character.ts` | `CharacterFile = ObjectFile & { kind: 'character'; base: 'quaternius-universal' \| 'makehuman-hm08' \| 'kaykit'; params: { height: number /* 0..1 */; build: number; genderPresentation: number /* -1..1 */; face: Record<string, number> }; style: 'stylized' \| 'realistic' \| 'videogame'; loops: string[] }` | parse tests |
| 4.2 Base registry + blend-shape mapping | `engine/src/character/bases/*.ts`, `assets/base/characters/makehuman/` fetch | `CharacterBase = { id; mesh; rig; shapes: Record<param, blendshapeName \| (v)=>weights>; defaultMaterials }`; `buildCharacter(file): Promise<Object3D>` | snapshot per base at params 0/0.5/1 |
| 4.3 Loop library cache | `scripts/build-loop-cache.mjs` → `assets/base/animations/cache/<base>/<clip>.glb` | prebuilt retargeted idle/walk/run/jump per base using 3.3 | CI builds cache; size budget < 30 MB total |
| 4.4 Character UI | `app/src/components/CharacterPanel.tsx`, "New character" flow in inventory | sliders + style segmented + loop picker + turntable button (uses 2.5 with a camera orbit track) | e2e: create, adjust, render 3 s turntable MP4 |
| 4.5 Skill `zee-character` | `skills/zee-character/SKILL.md` | — | docs test |

# Phase 5 — Industry export, extension API, eject, node view, MCP

**Done when:** exports open correctly in Blender, Unity and Quick Look; a user ejects and keeps working; `zee.config.ts` registers a custom preset and panel.

| Task | Files | Interfaces produced | Acceptance |
|---|---|---|---|
| 5.1 Export pipeline | `engine/src/export/{gltf,obj,stl,ply,usdz,fbx}.ts`, `export/optimize.ts` | `exportObject(stage \| file, format: 'glb' \| 'gltf' \| 'obj' \| 'stl' \| 'ply' \| 'usdz' \| 'fbx', opts: { optimize: 'none' \| 'web' \| 'max'; draco?: boolean; ktx2?: boolean }): Promise<ExportResult { blob; warnings: string[] }>`; glTF-Transform `prune, dedup, weld, quantize, draco/meshopt`; FBX returns `warnings` containing "best effort" and is labelled in the UI | round-trip: GLB → gltf-transform inspect → same mesh/skin counts; USDZ validated with `usdchecker` when available in CI, else skipped |
| 5.2 `zee-tool export` + Export dialog | `cli/src/commands/export.ts`, `app/src/components/ExportDialog.tsx` | — | CI exports every fixture to every format |
| 5.3 `zee-tool validate` + hooks | `cli/src/commands/validate.ts`, `skills/hooks/pre-commit.sh`, `skills/hooks/pre-export.sh` | schema, missing files, license entry in REFERENCES for assets, polygon budget (`--max-tris`, default 500k) and texture budget (`--max-texture`, default 4096) | exit 0/2 tests |
| 5.4 Extension API | `engine/src/extend/defineConfig.ts`, `app/src/extend/loadConfig.ts` | `defineZeeConfig({ presets?: { shaders?; lighting?; render? }; panels?: DrawerSection[]; exporters?: Exporter[]; hooks?: { beforeRender?; afterExport? }; skills?: string[] })` loaded from `zee/zee.config.ts` through Vite | example workspace registers a `neon` shader preset and a "Notes" panel; e2e sees both |
| 5.5 `zee-tool eject` | `cli/src/commands/eject.ts` | copies `packages/app` source into `zee/app/`, rewrites `package.json` deps to raw libs, writes `zee/app/EJECTED.md`; `init --eject` runs it after init | test in tmp repo: `pnpm dev` from the ejected app serves the same e2e suite |
| 5.6 Shader node view (advanced) | `app/src/components/NodeView/*`, `engine/src/shaders/graph.ts` | `ShaderGraph = { nodes: { id; type; params }[]; edges: { from; to }[] }` serializable to/from TSL for presets and custom modules | e2e: edit a node param and see the preset bar update |
| 5.7 Optional MCP server | `packages/mcp/` | tools: `list_objects`, `read_object`, `write_object`, `render_preview`, `scene_tree` over the dev server HTTP | integration test with an MCP client |
| 5.8 Skills `zee-export`, `zee-ui`; publish | `skills/…`, `.github/workflows/release.yml` (changesets) | — | `npx zee-tool@next init` works from a clean machine |

---

## Verification (whole plan)

- Each task ends green on `pnpm typecheck && pnpm test` and, from Task 0.9 on, `pnpm test:e2e`.
- Phase gates are the "Done when" sentences; each is an e2e spec named `phase-N-acceptance.spec.ts`.
- Manual check per phase: run `pnpm dev`, perform the phase's acceptance by hand in the browser, and attach a screenshot or render to the PR.
- `docs/REFERENCES.md` has no row with `verified = no` for anything under `dependency` or `asset` by the end of Phase 3.
