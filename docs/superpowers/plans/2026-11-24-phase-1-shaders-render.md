# Zee Tool Phase 1 — Shaders and Image Render Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Objects get real materials (six TSL presets plus custom shader modules) and procedural CSG meshes, edits become undoable, and any object renders to an image file from the UI or the CLI.

**Architecture:** Object files move to schema v2 (typed `materials`, `mesh.kind: 'procedural'`). Pure, Node-safe definitions (schemas, preset parameters, render presets, procedural geometry) live in the engine root or `@zee-tool/engine/mesh` and are unit-tested in Node. Everything that needs a GPU (TSL materials on the Stage, `renderImage`) lives in `@zee-tool/engine/stage`. The app adds a material drawer section, undo/redo over file text, and a render dialog. The CLI renders headlessly by driving the app's `?render=` view with playwright-core.

**Tech Stack:** three 0.187 (TSL, node materials), three-bvh-csg 0.0.19 + three-mesh-bvh 0.9, zod 4, pngjs, playwright-core 1.65, React 19, Base UI, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-24-zee-tool-design.md` (sections 5–8, 10). Master plan: `docs/superpowers/plans/2026-11-24-zee-tool-implementation.md`, Phase 1 table. This plan renumbers that table (mapping in the last section).

## Global Constraints

- All Phase 0 constraints still apply: TSL node materials only (`ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile` forbidden, grep-tested); English everywhere; every external dependency or asset gets a `docs/REFERENCES.md` row.
- Engine root export (`@zee-tool/engine`) and `@zee-tool/engine/mesh` stay Node-safe: no `three/webgpu`, no DOM. GPU code goes under `packages/engine/src/stage/` or `packages/engine/src/shaders/` files imported only by the stage entry.
- engine and cli compile with `module: NodeNext`; relative imports carry `.js`.
- Object files are `version: 2`. `parseObjectFile` accepts v1 and v2 input and always returns v2; `serializeObjectFile` always writes v2. Any version other than 1 or 2 yields a `SchemaError` whose first issue path is `version`.
- Material binding (Phase 1): `materials: []` means the mesh's own materials (GLB) or the default grey PBR (primitive, procedural). Otherwise `materials[0]` applies to every mesh in the object; extra entries are ignored with a warning.
- Color params are `#rrggbb`; texture params are a path relative to the object file or `builtin:<path>` served from `packages/engine/assets/`.
- Custom shader modules are `*.tsl.js` plain ES modules with no `import` statements (contract in Task 1.6).
- Renders are written to `zee/renders/<objectId>-<presetId>.<ext>` unless `--out` is given.
- Shared files owned by the controller: `packages/engine/src/index.ts`, every `package.json` dependency list, `packages/engine/package.json` `exports`. Implementers do not commit, do not run `pnpm add`/`pnpm install`, and list what they need in their report.

## Review Focus

1. A v1 object file written by an agent opens, renders, and after one drawer edit is saved as v2 with every field preserved. → Task 1.1 test `migrates a v1 file to v2 losslessly`; Task 1.12 `materials.spec.ts`.
2. A hand-edited material param that is out of range or of the wrong type (`bands: 50`, `color: "red"`) renders with the clamped or default value and the drawer shows a warning; nothing throws. → Task 1.2 `resolveParams` tests; Task 1.8 warning UI; Task 1.12.
3. A custom shader module with a syntax error or a throwing factory: the tab shows `Shader module failed: <message>`, the object keeps rendering with the default material, and fixing the file recovers without a page reload. → Task 1.6 test; Task 1.12 `shader-module.spec.ts`.
4. A CSG tree whose result is empty (subtracting a larger box from a smaller one) renders nothing and shows the warning `procedural mesh is empty`, not an exception. → Task 1.3 test; Task 1.12 `procedural.spec.ts`.
5. Undo after an agent changed the same file must not overwrite the agent's edit: the entry is skipped and a notice says so. → Task 1.4 test `skips undo when the file changed on disk`; Task 1.12 `undo.spec.ts`.

## Waves

| Wave | Tasks (parallel within a wave) | Needs |
|---|---|---|
| 1 | 1.1 schema v2 · 1.2 params + built-in assets + plugin · 1.3 procedural geometry · 1.4 undo/redo · 1.5 render presets | interfaces commit (done) |
| 2 | 1.6 TSL materials on the Stage | 1.1, 1.2, 1.3 |
| 3 | 1.7 `renderImage` · 1.8 material drawer section · 1.9 skills and examples | 1.6 (1.8 also 1.4; 1.9 also 1.5) |
| 4 | 1.10 `zee-tool render` · 1.11 render dialog | 1.7 |
| 5 | 1.12 Phase 1 e2e acceptance | all |

---

### Task 1.1: Object schema v2 with typed materials and procedural meshes

**Files:**
- Modify: `packages/engine/src/schema/object.ts`, `packages/engine/test/schema-object.test.ts`
- Create: `packages/engine/src/schema/migrations.ts`
- Modify (version-2-as-invalid fixtures become version 99): `packages/cli/test/*.test.ts`, `packages/app/test/*.test.ts`, `packages/app/e2e/errors.spec.ts`
- Modify: `scripts/gen-schema-docs.mjs` (handle `anyOf`/`$ref`/`$defs`), regenerate `skills/zee-object/references/object-schema.md` and its copies in `packages/cli/template/skills/` and `examples/zee/skills/`
- Modify: `packages/cli/template/objects/sample-cube.object.json`, `examples/zee/objects/sample-cube.object.json` (rewrite as v2)
- Modify: `skills/zee-object/SKILL.md` (version 2, materials and procedural mention, link to the zee-shader and zee-mesh skills by name)

**Interfaces:**
- Consumes (already committed): `schema/common.ts` (`Vec3`, `vec3Schema`, `ID_PATTERN`, `PRIMITIVE_KINDS`), `schema/material.ts` (`MaterialSpec`, `materialSpecSchema`), `schema/meshOps.ts` (`MeshOp`, `meshOpSchema`, `checkMeshOpLimits`).
- Produces:
  ```ts
  export type { Vec3 } from './common.js'             // keep the existing public name
  export const OBJECT_FILE_VERSION = 2
  export type MeshSource =
    | { kind: 'primitive'; primitive: PrimitiveKind; size?: Vec3; segments?: number }
    | { kind: 'glb'; src: string }
    | { kind: 'procedural'; root: MeshOp }
  export interface ObjectFile { version: 2; id; name; mesh: MeshSource; transform; materials: MaterialSpec[]; rig: null; deformers: unknown[]; animations: unknown[] }
  export const objectFileSchema            // v2, `.strict()` at every object level
  export function parseObjectFile(json: unknown, filePath: string): ObjectFile   // v1 | v2 in, v2 out
  export function serializeObjectFile(file: ObjectFile): string                  // unchanged rules, v2
  export function defaultObjectFile(id, name, mesh): ObjectFile                  // version 2, materials []
  // migrations.ts
  export function migrateObjectFile(json: Record<string, unknown>): Record<string, unknown>  // v1 -> v2 shape, before zod
  ```

- [ ] **Step 1: Write failing tests** in `schema-object.test.ts` (keep the existing ones, adapting `version`):
  - `migrates a v1 file to v2 losslessly`: a v1 object with transform `[1,2,3]/[0,90,0]/[2,2,2]` parses to `version: 2` with the same transform, `materials: []`.
  - `rejects version 99 with issues[0].path "version"` (replaces the old "rejects version 2").
  - `rejects an unknown top-level key "colour"` (strict).
  - `parses a toon material spec` `{ id: 'main', preset: 'toon', params: { bands: 4 } }`.
  - `rejects a module material whose path does not end in .tsl.js`.
  - `parses a procedural mesh` `{ kind: 'procedural', root: { op: 'subtract', a: { op: 'primitive', primitive: 'box' }, b: { op: 'primitive', primitive: 'sphere', size: [1.2,1.2,1.2] } } }`.
  - `rejects a procedural tree deeper than 16` with a message containing `levels deep`.
  - `serializeObjectFile writes version 2`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine test schema-object` → FAIL.
- [ ] **Step 3: Implement.** `parseObjectFile`: if `json` is not a plain object → zod error as today; read `version`: `1` → `migrateObjectFile`, `2` → as is, anything else → `SchemaError(filePath, [{ path: 'version', message: 'Unsupported version <v>; expected 1 or 2' }])`. Procedural limits via `superRefine` calling `checkMeshOpLimits` with issue path `mesh.root`. `.describe()` every new field.
- [ ] **Step 4: Update every test that used `version: 2` as the invalid example** to `99` (`rg -n '"version": ?2|version: 2|version 2' packages`), rewrite the two sample-cube files as v2, extend `gen-schema-docs.mjs` so `anyOf` renders as a "one of" list and `$ref` links to a section per `$defs` entry, run `pnpm docs:schema` twice (second run byte-identical), copy the regenerated reference into the template and examples copies.
- [ ] **Step 5: Run** `pnpm --filter @zee-tool/engine test && pnpm --filter zee-tool test && pnpm --filter @zee-tool/app test` → PASS. Report; do not commit.

---

### Task 1.2: Preset parameters, built-in matcaps, plugin built-in route and binary-safe PUT

**Files:**
- Create: `packages/engine/src/shaders/params.ts`, `packages/engine/test/params.test.ts`
- Create: `scripts/make-matcaps.mjs`, `packages/engine/assets/matcaps/{clay,studio,chrome}.png`, `packages/engine/assets/LICENSE`, `packages/engine/test/matcaps.test.ts`
- Modify: `packages/app/src/vite/workspacePlugin.ts`, `packages/app/test/workspacePlugin.test.ts`
- Modify: `docs/REFERENCES.md` (pngjs row; the generated matcaps under "Base assets" as CC0, generated in-repo)

**Interfaces:**
- Consumes: `ShaderPreset`, `SHADER_PRESETS`, `ParamValue`, `COLOR_PATTERN`, `BUILTIN_PREFIX` from `schema/material.ts`.
- Produces (Node-safe, exported from the root by the controller):
  ```ts
  export type ParamType = 'number' | 'color' | 'boolean' | 'texture'
  export interface ParamDef { key: string; label: string; type: ParamType; default: ParamValue; min?: number; max?: number; step?: number; integer?: boolean; description?: string }
  export const PRESET_LABELS: Record<ShaderPreset, string>   // 'PBR','Toon','Pixel','Matcap','Clay','Glass'
  export const PRESET_PARAMS: Record<ShaderPreset, ParamDef[]>
  export const BUILTIN_TEXTURES: { ref: string; label: string }[]
  export interface ResolvedParams { values: Record<string, ParamValue>; warnings: string[] }
  export function resolveParams(defs: ParamDef[], params: Record<string, ParamValue>): ResolvedParams
  export function validateParamDefs(input: unknown): ParamDef[]   // throws Error('<index>.<field>: <problem>')
  ```
- Exact `PRESET_PARAMS` (key, type, default, range/step):
  - `pbr`: `color` color `#bfbfbf`; `metalness` number 0 [0,1] .01; `roughness` number 0.5 [0,1] .01; `emissive` color `#000000`; `emissiveIntensity` number 0 [0,10] .1
  - `toon`: `color` color `#4f9dff`; `bands` number 3 [2,8] 1 integer; `rimAmount` number 0.25 [0,1] .01; `rimColor` color `#ffffff`; `outlineWidth` number 0.015 [0,0.1] .001; `outlineColor` color `#111111`
  - `pixel`: `color` color `#e07a5f`; `levels` number 4 [2,16] 1 integer; `pixelSize` number 4 [1,16] 1 integer; `dither` boolean true
  - `matcap`: `matcap` texture `builtin:matcaps/clay.png`; `color` color `#ffffff`
  - `clay`: `color` color `#c9b7a5`; `roughness` number 0.85 [0.5,1] .01; `rim` number 0.15 [0,1] .01
  - `glass`: `color` color `#ffffff`; `transmission` number 1 [0,1] .01; `roughness` number 0.05 [0,1] .01; `ior` number 1.5 [1,2.333] .01; `thickness` number 0.5 [0,5] .05
- `BUILTIN_TEXTURES`: `builtin:matcaps/clay.png` "Clay", `builtin:matcaps/studio.png` "Studio", `builtin:matcaps/chrome.png` "Chrome".
- `resolveParams` rules and exact warning texts: missing → default, no warning; wrong type → default + `"<key>: expected <type>, using default"`; number outside range → clamped + `"<key>: <v> is outside <min>–<max>, clamped to <c>"`; `integer` → `Math.round` (no warning when already integral); color not matching `COLOR_PATTERN` → default + `"<key>: \"<v>\" is not a #rrggbb color, using default"`; texture must be a non-empty string; unknown key → dropped + `"<key>: unknown parameter, ignored"`.
- Plugin additions: `GET /__zee/builtin/<rel>` serves `<engine package root>/assets/<rel>` (root found with `createRequire(import.meta.url).resolve('@zee-tool/engine/package.json')`), same traversal guard and content types as `/asset/`; `PUT /__zee/file/<rel>` reads the body as a `Buffer` and writes it unchanged for non-object files (object files still decode UTF-8, validate and canonicalize); any request with an `Origin` header whose host differs from the `Host` header → 403.

- [ ] **Step 1: Write failing tests**: `params.test.ts` covers every rule above with the exact warning strings, that every `PRESET_PARAMS` default passes `resolveParams` with zero warnings, and `validateParamDefs` rejecting `[{ key: 'x', type: 'number' }]` (missing label/default) with a message starting `0.`; `matcaps.test.ts` decodes each PNG with pngjs: 256×256, center pixel alpha 255, the three files differ; plugin tests: builtin GET returns `image/png` bytes equal to the file, builtin traversal → 404, binary PUT of bytes `[0,255,1,254]` to `renders/x.bin` round-trips exactly, PUT with `Origin: http://evil.test` → 403 and file untouched.
- [ ] **Step 2: Run** the three test files → FAIL.
- [ ] **Step 3: Implement** `params.ts`; `make-matcaps.mjs` (pure math per pixel inside the unit circle, normal `n = (x, y, sqrt(1-x²-y²))`; clay: albedo (0.78, 0.74, 0.70), Lambert with light `normalize(-0.4, 0.5, 0.75)`, ambient 0.25, Blinn specular 0.15·pow(·,16); studio: warm key from top-left plus cool rim `pow(1-n.z, 3)`; chrome: banded environment by `n.y` with a dark horizon band; outside the circle copy the nearest edge color with alpha 255; deterministic, no randomness); run `pnpm --filter @zee-tool/engine assets:matcaps`; the plugin changes.
- [ ] **Step 4: Run** `pnpm --filter @zee-tool/engine test && pnpm --filter @zee-tool/app test` → PASS. Report the export line for the controller (`export * from './shaders/params.js'`).

---

### Task 1.3: Procedural geometry and CSG (`@zee-tool/engine/mesh`)

**Files:**
- Create: `packages/engine/src/mesh/primitives.ts` (moved from `stage/loadMesh.ts`), `packages/engine/src/mesh/procedural.ts`, `packages/engine/src/mesh/watertight.ts`, `packages/engine/src/mesh/index.ts`
- Modify: `packages/engine/src/stage/loadMesh.ts` (only to import `primitiveGeometry` from `../mesh/primitives.js`; no behavior change)
- Test: `packages/engine/test/procedural.test.ts`, `packages/engine/test/watertight.test.ts`
- Modify: `docs/REFERENCES.md` (three-bvh-csg 0.0.19 and three-mesh-bvh 0.9.18 rows become `dependency`, verified yes)

**Interfaces:**
- Consumes: `MeshOp` from `schema/meshOps.ts`, `PrimitiveKind`, `Vec3` from `schema/common.ts`.
- Produces (Node-safe; imports `three` core, `three-bvh-csg`, `three/addons/utils/BufferGeometryUtils.js` only):
  ```ts
  // mesh/primitives.ts
  export function primitiveGeometry(source: { primitive: PrimitiveKind; size?: Vec3; segments?: number }): BufferGeometry
  // mesh/procedural.ts
  export interface ProceduralResult { geometry: BufferGeometry; warnings: string[] }
  export function buildProcedural(root: MeshOp): ProceduralResult
  // mesh/watertight.ts
  export function isWatertight(geometry: BufferGeometry, tolerance?: number /* 1e-4 */): boolean
  // mesh/index.ts re-exports the three modules
  ```
- Rules: every leaf geometry is converted to non-indexed with `position`, `normal`, `uv` attributes before CSG; `transform` applies `Matrix4.compose(position, Quaternion from Euler in degrees XYZ, scale)` to a clone; `extrude` builds a `Shape` from `profile`, `ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 })`, then translates by `-depth/2` on z; booleans use `new Evaluator()` with `attributes = ['position', 'normal', 'uv']`, `useGroups = false`, operation `ADDITION | SUBTRACTION | INTERSECTION`. A result with zero triangles gets the warning `procedural mesh is empty`. No automatic non-watertight warning (BVH CSG output has T-junctions; `isWatertight` is a utility for later validation).
- `isWatertight`: weld positions with `mergeVertices` at `tolerance` (after deleting `normal`/`uv` attributes on a clone), then every undirected edge must belong to exactly two triangles.

- [ ] **Step 1: Write failing tests**: `isWatertight` true for `BoxGeometry(1,1,1)` and `SphereGeometry(0.5, 16, 8)`, false for `PlaneGeometry`; `buildProcedural` primitive box has 12 triangles and bbox ±0.5; union of two boxes 3 units apart has 24 triangles and is watertight; box (1) subtract sphere (size 1.2) has > 12 triangles, bbox still ±0.5 within 1e-6, no warnings; small box (0.5) subtract big box (2) → 0 triangles and warning `procedural mesh is empty`; `transform` with `position [2,0,0]` and `rotation [0,90,0]` moves the bbox center to x = 2; extrude of triangle `[[0,0],[1,0],[0,1]]` depth 1 is watertight and its bbox z spans −0.5..0.5.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm --filter @zee-tool/engine test` → PASS; `node --input-type=module -e "import('@zee-tool/engine/mesh')"` from `packages/cli` succeeds after `pnpm --filter @zee-tool/engine build`. Report.

---

### Task 1.4: Undo/redo over file text

**Files:**
- Create: `packages/app/src/state/history.ts`, `packages/app/test/history.test.ts`
- Modify: `packages/app/src/workspace/client.ts` (add `fetchText`, `saveText`), `packages/app/src/App.tsx` (history wiring, shortcuts, notice), `packages/app/src/components/Drawer.tsx` (optional `header` slot)

**Interfaces:**
- Produces:
  ```ts
  export interface HistoryEntry { path: string; label: string; before: string; after: string }
  export interface HistoryIO { read(path: string): Promise<string | null>; write(path: string, text: string): Promise<void> }
  export type HistoryResult =
    | { status: 'applied'; entry: HistoryEntry }
    | { status: 'skipped'; entry: HistoryEntry; reason: 'changed-on-disk' | 'missing' }
    | { status: 'empty' }
  export class History {
    constructor(io: HistoryIO, limit?: number /* 100 */)
    push(entry: HistoryEntry): void          // no-op when before === after; clears the redo stack; drops the oldest past `limit`
    undo(): Promise<HistoryResult>            // disk === entry.after → write before, move to redo; else skip and drop
    redo(): Promise<HistoryResult>            // disk === entry.before → write after, move to undo; else skip and drop
    get canUndo(): boolean; get canRedo(): boolean
    subscribe(cb: () => void): () => void     // fires after push/undo/redo
  }
  // client.ts
  export async function fetchText(path: string): Promise<string | null>     // 404 → null
  export async function saveText(path: string, text: string): Promise<void> // PUT as is
  ```
- App wiring: one `History` per app with `io = { read: fetchText, write: saveText }`. Every commit path that saves an object (today `commitTransform`; Task 1.8 adds `commitMaterials` through the same helper) pushes `{ path, label, before: serializeObjectFile(previous), after: serializeObjectFile(next) }` before calling `saveObject`. After an applied undo/redo, set `lastSaved` for that path from the written text so the echo is recognized. Shortcuts (ignored while `isTypingTarget`): `Cmd/Ctrl+Z` undo, `Shift+Cmd/Ctrl+Z` and `Ctrl+Y` redo, each `preventDefault`. Drawer header shows Undo and Redo icon buttons (`data-testid="undo"`, `"redo"`, disabled per `canUndo`/`canRedo`, tooltips with the shortcut and the entry label). A skipped result shows `data-testid="history-notice"` with text `Undo skipped: <file name> changed outside Zee Tool` (or `Redo skipped: …`) for 4 s.

- [ ] **Step 1: Write failing tests** with an in-memory `HistoryIO`: three pushes, undo twice, redo once → disk text equals the second `after`; push with `before === after` is ignored; push after undo clears redo; `skips undo when the file changed on disk` (disk text ≠ `after` → `skipped`, `changed-on-disk`, disk untouched, entry gone); `missing` when read returns null; limit 2 drops the oldest; subscribe fires on each mutation.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `history.ts`, client functions, App wiring and Drawer header. **Step 4: Run** `pnpm --filter @zee-tool/app test` and `pnpm --filter @zee-tool/app exec tsc -p tsconfig.json --noEmit` → PASS. Report.

---

### Task 1.5: Render presets (Node-safe)

**Files:**
- Create: `packages/engine/src/render/presets.ts`, `packages/engine/test/render-presets.test.ts`

**Interfaces:**
- Produces (exported from the root by the controller):
  ```ts
  export type ImageFormat = 'png' | 'webp' | 'jpg'
  export type RenderPresetGroup = 'social' | 'screen' | 'icon'
  export interface RenderPreset { id: string; label: string; group: RenderPresetGroup; width: number; height: number; format: ImageFormat; quality?: number; transparent: boolean; supersample: 1 | 2 | 4 }
  export const MAX_RENDER_DIMENSION = 8192
  export const RENDER_PRESETS: readonly RenderPreset[]
  export function getRenderPreset(id: string): RenderPreset | undefined
  export function validateRenderPreset(p: RenderPreset): string[]
  export function effectiveSupersample(p: Pick<RenderPreset, 'width' | 'height' | 'supersample'>): 1 | 2 | 4
  export function renderFileName(objectId: string, presetId: string, format: ImageFormat): string   // `${objectId}-${presetId}.${format}`
  export function imageMimeType(format: ImageFormat): string   // image/png | image/webp | image/jpeg
  ```
- `RENDER_PRESETS`, in this order (id, label, group, w×h, format, transparent, supersample, quality):
  `instagram-post` "Instagram post" social 1080×1080 png false 2 · `instagram-portrait` "Instagram portrait" social 1080×1350 png false 2 · `instagram-story` "Instagram story" social 1080×1920 png false 2 · `x-post` "X post" social 1600×900 png false 2 · `linkedin-post` "LinkedIn post" social 1200×627 png false 2 · `hd` "HD 1080p" screen 1920×1080 png false 2 · `uhd` "UHD 4K" screen 3840×2160 png false 2 · `appstore-6.9` "App Store 6.9″" screen 1320×2868 png false 2 · `app-icon` "App icon" icon 1024×1024 png true 4 · `sticker` "Sticker" icon 512×512 webp true 4 quality 0.92
- `validateRenderPreset` problems (exact texts): `width must be an integer between 16 and 8192`, same for height, `jpg cannot be transparent`, `quality must be between 0 and 1`, `supersample must be 1, 2 or 4`.
- `effectiveSupersample`: the largest of {4, 2, 1} that is ≤ `supersample` and keeps `max(width, height) × s ≤ MAX_RENDER_DIMENSION`.

- [ ] **Step 1: Write failing tests**: ten presets with unique ids in the listed order; every built-in validates with zero problems; `effectiveSupersample(uhd)` is 2 and `{3840, 2160, 4}` is 2; `{8192, 8192, 4}` is 1; app-icon is 4; validation messages for a 10×10 jpg transparent preset with quality 2; `renderFileName('hero','app-icon','png')` is `hero-app-icon.png`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. Report the export line (`export * from './render/presets.js'`).

---

### Task 1.6: TSL materials on the Stage, custom shader modules, procedural loading

**Files:**
- Create: `packages/engine/src/shaders/createMaterial.ts`, `packages/engine/src/shaders/presets/{pbr,toon,pixel,matcap,clay,glass}.ts`, `packages/engine/src/shaders/moduleMaterial.ts`
- Modify: `packages/engine/src/stage/Stage.ts`, `packages/engine/src/stage/loadMesh.ts`, `packages/engine/src/stage/index.ts`
- Test: `packages/engine/test/createMaterial.test.ts`, `packages/engine/test/moduleMaterial.test.ts`, fixtures `packages/engine/test/fixtures/shaders/{stripes,broken-syntax,throws,bad-params}.tsl.js`

**Interfaces:**
- Consumes: `MaterialSpec`, `isModuleMaterial`, `BUILTIN_PREFIX` (schema/material), `PRESET_PARAMS`, `resolveParams`, `validateParamDefs`, `ParamDef` (Task 1.2), `buildProcedural` (Task 1.3, `../mesh/procedural.js`).
- Produces (stage subpath):
  ```ts
  export interface MaterialContext {
    resolveTexture(ref: string): string     // 'builtin:x' → builtinBaseUrl + x; else new URL(ref, objectBaseUrl)
    resolveModule(ref: string): string      // new URL(ref, objectBaseUrl)
    loadTexture?(url: string): Promise<Texture>   // default TextureLoader (sRGB for color maps)
    moduleVersion?: number                  // appended as ?v=<n> to bust the import cache
  }
  export interface MaterialBuild {
    key: string                             // 'preset:<name>' | 'module:<resolved url>'
    material: NodeMaterial
    shells: NodeMaterial[]                  // extra hull passes (toon outline)
    warnings: string[]
    update(params: Record<string, ParamValue>): Promise<string[]>   // in place via uniforms; returns warnings
    dispose(): void
  }
  export class ShaderModuleError extends Error { readonly module: string }   // name 'ShaderModuleError', cause kept
  export function createMaterial(spec: MaterialSpec, ctx: MaterialContext): Promise<MaterialBuild>
  export interface MaterialReport { warnings: string[]; error: string | null }
  // Stage
  interface StageOptions { canvas; background?; builtinBaseUrl?: string /* absolute, ends with '/' */ }
  setObject(file: ObjectFile, baseUrl: string): Promise<MaterialReport>   // loads mesh, applies transform and materials
  applyMaterials(materials: MaterialSpec[], opts?: { moduleVersion?: number }): Promise<MaterialReport>
  ```
- Custom module contract (also documented by Task 1.9):
  ```js
  // zee/shaders/stripes.tsl.js — no import statements
  export const base = 'standard'            // 'standard' | 'physical' | 'toon' | 'basic' (default 'standard')
  export const params = [ { key: 'colorA', label: 'Color A', type: 'color', default: '#ff5a36' }, … ]  // ParamDef[]
  export default function create({ tsl, uniforms }) {   // tsl = the full `three/tsl` namespace, uniforms[key] = uniform node per param
    const { mix, step, fract, uv } = tsl
    return { colorNode: mix(uniforms.colorA, uniforms.colorB, step(0.5, fract(uv().x.mul(uniforms.count)))) }
  }   // allowed keys: colorNode, normalNode, roughnessNode, metalnessNode, emissiveNode, opacityNode, positionNode
  ```
- Preset implementation notes (all via `three/webgpu` node materials and `three/tsl`; every numeric/color param is a `uniform()` so `update` only mutates `.value`):
  - pbr → `MeshStandardNodeMaterial` (color, metalness, roughness, emissive × emissiveIntensity).
  - toon → `MeshToonNodeMaterial` with a `DataTexture` gradient map of `bands` texels (Nearest filtering; rebuilt in `update` when `bands` changes); rim: `emissiveNode = rimColor × smoothstep(1 − rimAmount, 1, 1 − dot(normalView, positionViewDirection))`; outline shell: `MeshBasicNodeMaterial` with `side = BackSide`, `colorNode = outlineColor`, `positionNode = positionLocal + normalLocal × outlineWidth`; `shell.visible = outlineWidth > 0`.
  - pixel → `MeshLambertNodeMaterial`, flat shading, and `outputNode` posterizing `output.rgb` to `levels` steps with a 4×4 Bayer threshold from `screenCoordinate / pixelSize` when `dither` is true.
  - matcap → `MeshMatcapNodeMaterial` with `matcap` texture loaded through `ctx.loadTexture(ctx.resolveTexture(value))` and color tint.
  - clay → `MeshStandardNodeMaterial` with `metalness 0`, roughness, and `emissiveNode = color × rim × pow(1 − dot(normalView, positionViewDirection), 3)`.
  - glass → `MeshPhysicalNodeMaterial` (color, transmission, roughness, ior, thickness, `transparent = true`).
- Stage rules: `materials: []` restores each mesh's original material (remembered per mesh on load); otherwise `materials[0]` is built once and assigned to every `Mesh`, shells are added as child meshes named `__zee_shell` sharing the geometry; extra materials → warning `only the first material is applied in this version`. If the next spec has the same `key` as the current build, call `update` (live edits stay cheap); otherwise build the new one, then swap and dispose the old. A `ShaderModuleError` (import failure, invalid `params`, factory throws, unknown returned key) yields `report.error = 'Shader module failed: <message>'` and the default grey PBR. `loadMesh` handles `kind: 'procedural'` with `buildProcedural` and stores warnings in `object.userData.zeeWarnings`; `setObject` merges them into its report. `disposeObject` also disposes textures referenced by materials (follow-up from the Phase 0 review).

- [ ] **Step 1: Write failing tests** (Node; node materials and TSL build without a renderer): each preset returns the expected material class; toon with `outlineWidth 0.02` has one shell, `update({ outlineWidth: 0 })` sets it invisible; `update({ bands: 5 })` gives a gradient map of width 5; out-of-range params surface `resolveParams` warnings in `warnings`; matcap uses an injected `loadTexture` with the URL `http://x/builtin/matcaps/clay.png` for `builtinBaseUrl http://x/builtin/`; module material from `file://…/stripes.tsl.js` exposes `colorNode` and two `update`-able uniforms; `broken-syntax`, `throws` and `bad-params` each reject with `ShaderModuleError`; the existing no-ShaderMaterial grep test still passes over the new files.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm --filter @zee-tool/engine test && pnpm --filter @zee-tool/engine exec tsc -p tsconfig.json --noEmit` → PASS. Then verify in a real browser once: run `pnpm dev`, open the sample cube, and in the browser console set a toon material through `window.__zeeStage` only if such a debug hook exists — otherwise skip and say so; the e2e task covers it. Report.

---

### Task 1.7: `Stage.renderImage`

**Files:**
- Create: `packages/engine/src/render/renderImage.ts` (browser-only, exported from the stage entry), `packages/engine/test/renderImage.test.ts` (pure helpers only)
- Modify: `packages/engine/src/stage/Stage.ts`, `packages/engine/src/stage/index.ts`

**Interfaces:**
- Consumes: `RenderPreset`, `effectiveSupersample`, `imageMimeType` (Task 1.5).
- Produces:
  ```ts
  export interface RenderResult { blob: Blob; width: number; height: number; supersample: 1 | 2 | 4 }
  // Stage
  renderImage(preset: RenderPreset): Promise<RenderResult>
  // render/renderImage.ts (pure, unit-tested)
  export function renderBackingSize(preset: RenderPreset): { width: number; height: number; supersample: 1 | 2 | 4 }
  ```
- Algorithm (one renderer, no second WebGL/WebGPU context): stop the loop; remember canvas backing size, pixel ratio, camera aspect/frustum, `scene.background`, clear color and alpha; set pixel ratio 1 and `renderer.setSize(w × s, h × s, false)`; set camera aspect to `w / h` (ortho frustum likewise); when `preset.transparent`, set `scene.background = null` and clear alpha 0; `await renderer.renderAsync(scene, camera)` if available, else `render`; in the same task draw the renderer's canvas onto a 2D canvas of `w × h` with `imageSmoothingQuality = 'high'` (this performs the supersample downscale); `toBlob(imageMimeType(format), quality)`; restore everything in `finally` and restart the loop if it was running. Opaque jpg/png renders composite over the scene background color.

- [ ] **Step 1: Write failing tests** for `renderBackingSize` (instagram-post → 2160×2160, s 2; uhd → 7680×4320, s 2; app-icon → 4096×4096, s 4).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** engine tests and typecheck → PASS; then verify in headless Chromium with a throwaway Playwright script in the scratchpad (not committed) that `renderImage(getRenderPreset('instagram-post'))` on the sample cube yields a 1080×1080 PNG with > 5 % non-background pixels, that `app-icon` has alpha 0 at pixel (0,0), and that an object placed at `position [0, 0.8, 0]` with the `front` preset produces more non-background pixels in the top half than in the bottom half (orientation). The app has no `?render` view yet; mount a Stage directly from a scratch HTML page served by Vite, or report what you could not verify. Report.

---

### Task 1.8: Material drawer section

**Files:**
- Create: `packages/app/src/components/MaterialSection.tsx`, `packages/app/src/components/ParamField.tsx`, `packages/app/src/state/gesture.ts`
- Modify: `packages/app/src/components/TransformSection.tsx` (use the shared gesture hook; behavior unchanged), `packages/app/src/App.tsx`, `packages/app/src/components/Viewport.tsx`
- Test: `packages/app/test/MaterialSection.test.tsx`, `packages/app/test/ParamField.test.tsx`; existing `TransformSection.test.tsx` must still pass unchanged

**Interfaces:**
- Consumes: `PRESET_PARAMS`, `PRESET_LABELS`, `BUILTIN_TEXTURES`, `resolveParams`, `SHADER_PRESETS`, `MaterialSpec`, `isModuleMaterial` (root); `Stage.applyMaterials`, `MaterialReport` (stage); `History` wiring from Task 1.4.
- Produces:
  ```ts
  // gesture.ts — extracted from TransformSection, same semantics
  export function useGesture<T>(opts: { value: T; externalChange: number; onChange(v: T): void; onCommit(v: T): void; onReload(pending: T): void; onGestureChange?(active: boolean): void; equals(a: T, b: T): boolean }): { update(next: T): void; end(mode: 'commit' | 'cancel'): void; live: T | null }
  // MaterialSection props
  { value: MaterialSpec[]; moduleParams: ParamDef[] | null; warnings: string[]; error: string | null; externalChange: number; onChange(next: MaterialSpec[]): void; onCommit(next: MaterialSpec[]): void; onReload(pending: MaterialSpec[]): void; onGestureChange?(active: boolean): void }
  // ParamField props
  { def: ParamDef; value: ParamValue; onChange(v: ParamValue): void; onCommitGesture(): void; disabled?: boolean }
  ```
- UI: preset bar = one toggle per option in order `Source`, `PBR`, `Toon`, `Pixel`, `Matcap`, `Clay`, `Glass` (plus `Custom` shown and selected only for a module material; selecting a preset from Custom asks no confirmation but keeps nothing of the module). `Source` writes `materials: []`; a preset writes `[{ id: 'main', preset, params: {} }]` (switching presets drops params). Fields come from `PRESET_PARAMS[preset]` or the module's `params`, showing `resolveParams(...).values`; number fields reuse the transform field look and scrub rule (step = `def.step`, Shift ×10, Alt ×0.1, clamped to min/max, rounded when `integer`); color = swatch button opening a native `<input type="color">` plus hex text; boolean = Base UI Switch; texture = select of `BUILTIN_TEXTURES` plus "Custom path…" text input. Only params that differ from the default are written to the file. Warnings render as a list `data-testid="material-warnings"`; `error` as `data-testid="material-error"`. Test ids: `material-preset-<source|pbr|toon|pixel|matcap|clay|glass|custom>` (with `aria-pressed`), `param-<key>` (input), `param-<key>-scrub`.
- App/Viewport wiring: `commitMaterials(path, materials)` uses the same save + history helper as transforms (label `Material`). Live edits call `stage.applyMaterials(next)`. Viewport keeps `materialsKey = JSON.stringify(file.materials)` beside `meshKey`; a changed key with the same mesh calls `applyMaterials`; when any material is a module, every `WorkspaceEvent` re-applies with `moduleVersion = workspaceEventCount` so edits to the module hot-reload. Viewport reports each `MaterialReport` to App (`onReport(path, report)`); the Object section lists `report.warnings` (`data-testid="object-warnings"`). Module params for the drawer come from a Stage accessor `stage.currentModuleParams(): ParamDef[] | null` — add it to Stage in this task (one getter, no other Stage change).

- [ ] **Step 1: Write failing tests**: clicking Toon calls `onCommit` with `[{ id: 'main', preset: 'toon', params: {} }]`; Source → `[]`; typing `5` + Enter in `param-bands` commits `params.bands = 5` only; a value equal to the default is omitted; `warnings` render; scrub with Shift multiplies `def.step` by 10; color hex input rejects `red` (field invalid, no commit); TransformSection tests still pass.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** app tests, app typecheck and `pnpm --filter @zee-tool/app build` → PASS; then run `pnpm dev`, switch the sample cube through all presets in a browser and check each renders. Report.

---

### Task 1.9: Skills and example content

**Files:**
- Create: `skills/zee-shader/SKILL.md`, `skills/zee-shader/references/presets.md` (generated), `skills/zee-shader/references/module-contract.md`, `skills/zee-mesh/SKILL.md`, `skills/zee-mesh/references/mesh-ops.md` (generated), `skills/zee-render/SKILL.md`, `skills/zee-render/references/render-presets.md` (generated)
- Modify: `scripts/gen-schema-docs.mjs` (also render `PRESET_PARAMS`, `meshOpSchema`, `RENDER_PRESETS`), `packages/engine/test/schema-docs.test.ts` (one up-to-date assertion per generated file), `packages/cli/package.json` `prebuild` (copy every `skills/zee-*` folder), `packages/cli/test/template-skills.test.ts` (iterate all skills), `skills/README.md`
- Create: `examples/zee/shaders/stripes.tsl.js`, `examples/zee/objects/toon-torus.object.json`, `examples/zee/objects/csg-bracket.object.json`, `examples/zee/objects/stripes-sphere.object.json`; copy `stripes.tsl.js` into `packages/cli/template/shaders/`

**Interfaces:** consumes the exported data from Tasks 1.2, 1.3 (`meshOpSchema` from root), 1.5, and the module contract from Task 1.6 (read `packages/engine/src/shaders/moduleMaterial.ts` for the actual rules; document what the code does).

- Each SKILL.md: frontmatter `name`, `description`; When to use; Workflow (edit files, run `npx zee-tool validate`, look at the tab or run `npx zee-tool render <id> --preset <id>` once Task 1.10 lands — write the render command as documented in Task 1.10's interface); Rules; two complete examples; Troubleshooting with the exact warning texts from Tasks 1.2, 1.3 and 1.6. Under 150 lines each.

- [ ] Steps: write the failing up-to-date tests; extend the generator; write the skills and examples (every example object must pass `parseObjectFile`; add a test that parses all `examples/zee/objects/*.object.json`); run `pnpm docs:schema` twice; run engine and cli tests → PASS. Report.

---

### Task 1.10: `zee-tool render` (headless)

**Files:**
- Create: `packages/cli/src/commands/render.ts`, `packages/cli/src/headless/browser.ts`, `packages/app/src/RenderView.tsx`
- Modify: `packages/cli/src/index.ts` (command, options, positionals, `--port` validation), `packages/app/src/main.tsx` (route on `?render=`)
- Test: `packages/cli/test/render.test.ts`, `packages/cli/test/dev-args.test.ts` (extend)

**Interfaces:**
- Consumes: `runDev` (cli), `getRenderPreset`, `renderFileName` (Task 1.5), `Stage.renderImage` (Task 1.7), `CAMERA_PRESETS` keys.
- Produces:
  ```ts
  export interface RenderOptions { cwd: string; workspace?: string; target: string; preset: string; out?: string; camera?: CameraPresetName; software?: boolean; chromiumPath?: string }
  export interface RenderOutcome { file: string; width: number; height: number }
  export async function runRender(opts: RenderOptions): Promise<RenderOutcome>
  export class ChromiumNotFoundError extends Error {}   // message: 'Chromium not found. Run `npx playwright install chromium` or set ZEE_CHROMIUM_PATH.'
  export function resolveRenderTarget(ws: WorkspacePaths, index: WorkspaceIndex, target: string): string   // object path; accepts an id, a path relative to ws.root, or a path relative to cwd
  // ParsedArgs gains `args: string[]` (positionals after the command); options add preset, out, camera (string) and software (boolean)
  ```
- CLI: `zee-tool render <id|path> --preset <id> [--out <file>] [--camera front|back|left|right|top|bottom|iso] [--software]`. Exit 0 and print `Rendered <file> (<w>×<h>)`; exit 2 for usage errors (missing target or preset, unknown preset listing valid ids, unknown camera, `--port` not an integer 1–65535), unknown object, object with schema errors, or `ChromiumNotFoundError`; exit 1 otherwise.
- Browser: `chromium.launch({ headless: true, executablePath: opts.chromiumPath ?? process.env.ZEE_CHROMIUM_PATH ?? undefined, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(software || process.env.CI ? ['--use-angle=swiftshader'] : [])] })`; a launch error mentioning `Executable doesn't exist` becomes `ChromiumNotFoundError`. Start `runDev` on a free port, open `<url>/?render=<objectPath>&preset=<id>[&camera=<name>]`, `waitForFunction(() => window.__zeeRender?.status !== undefined && window.__zeeRender.status !== 'pending', { timeout: 60_000 })`, read `{ status: 'done', dataUrl, width, height } | { status: 'error', message }`, write the decoded bytes to `out ?? <ws.renders>/<renderFileName(id, preset, format)>`, close browser and server in `finally`.
- RenderView: full-window, no chrome; fetches the object, creates a Stage on a canvas sized to the preset aspect (longest side 512 CSS px), `setObject`, applies the camera preset if given, waits two animation frames, calls `renderImage`, converts the blob to a data URL and sets `window.__zeeRender`; any failure sets `{ status: 'error', message }`. While working, `window.__zeeRender = { status: 'pending' }`.

- [ ] **Step 1: Write failing tests**: `resolveRenderTarget` for id, root-relative path and unknown (throws message `No object "x" in the workspace`); `parseArgs(['render','hero','--preset','hd'])` gives `args ['hero']` and `options.preset 'hd'`; `--port abc` → `main` returns 2; `--preset nope` → 2 with the valid ids in stderr; integration (skipped unless `ZEE_CHROMIUM_PATH` is set or `playwright-core` finds a browser): render the template's `sample-cube` with `instagram-post` into a tmp workspace → file exists, PNG 1080×1080.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** cli tests (with `ZEE_CHROMIUM_PATH` set by the controller's environment note), cli and app typecheck → PASS. Report.

---

### Task 1.11: Render dialog

**Files:**
- Create: `packages/app/src/components/RenderDialog.tsx`, `packages/app/test/RenderDialog.test.tsx`
- Modify: `packages/app/src/App.tsx` (open button and dialog), `packages/app/src/components/TabStrip.tsx` (optional `actions` slot on the right), `packages/app/src/workspace/client.ts` (`saveBinary(path, blob)`)

**Interfaces:**
- Consumes: `RENDER_PRESETS`, `getRenderPreset`, `validateRenderPreset`, `effectiveSupersample`, `renderFileName` (root); `Stage.renderImage` (stage).
- Produces: `RenderDialog` props `{ open: boolean; onOpenChange(open: boolean): void; objectId: string; render(preset: RenderPreset): Promise<RenderResult>; save(fileName: string, blob: Blob): Promise<string /* workspace path */> }`.
- UI (Base UI Dialog): preset select grouped Social / Screen / Icon plus `Custom`; width and height number fields (editing either switches to Custom); format segmented png/webp/jpg; transparent switch (disabled with a tooltip for jpg); supersample segmented 1/2/4 with the effective value shown when capped (`render-effective-supersample`, text `Effective ×<n> (GPU limit)`); validation problems from `validateRenderPreset` disable Render and list the messages; Render shows a spinner and Cancel (cancel discards the pending result); the result shows a preview image, its size, **Download** (object URL, file name `renderFileName`) and **Save to workspace** (writes `renders/<name>`, then shows `Saved to renders/<name>`). Test ids: `render-open`, `render-preset`, `render-width`, `render-height`, `render-format-<png|webp|jpg>`, `render-transparent`, `render-supersample-<1|2|4>`, `render-effective-supersample`, `render-problems`, `render-start`, `render-cancel`, `render-preview`, `render-download`, `render-save`, `render-saved`, `render-error`. The open button sits in the tab strip's right side, disabled when no ready tab is active.

- [ ] **Step 1: Write failing component tests** with a fake `render` and `save`: choosing `app-icon` sets 1024×1024 png, transparent on, ×4; typing width 20000 lists `width must be an integer between 16 and 8192` and disables Render; picking jpg disables transparent; uhd with ×4 shows `Effective ×2 (GPU limit)`; Render then Save calls `save('hero-instagram-post.png', blob)` and shows `Saved to renders/hero-instagram-post.png`; Cancel ignores a late result.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** app tests, typecheck, build → PASS. Report.

---

### Task 1.12: Phase 1 e2e acceptance

**Files:**
- Create: `packages/app/e2e/{materials,shader-module,procedural,undo,render-dialog,cli-render,phase-1-acceptance}.spec.ts`
- Modify: `packages/app/e2e/helpers/workspace.ts` (helpers for writing materials, modules and procedural objects; `runCli(args, cwd)`)

- Specs (each asserting the Review Focus item named):
  - `materials.spec.ts`: a v1 object opens, Toon click → disk `materials[0].preset === 'toon'` and `version === 2` with the original transform (RF1); screenshot differs from PBR by > 1 %; scrub `param-outlineWidth-scrub` → disk changes once; an agent writes `params: { bands: 50 }` → `material-warnings` contains `bands: 50 is outside 2–8, clamped to 8` (RF2).
  - `shader-module.spec.ts`: write `shaders/stripes.tsl.js` and an object using it → viewport renders > 5 %; overwrite the module with a syntax error → `material-error` contains `Shader module failed`, viewport still > 5 %; restore → error disappears within 3 s (RF3).
  - `procedural.spec.ts`: box minus sphere renders > 5 %; small-minus-big shows `procedural mesh is empty` in `object-warnings` (RF4).
  - `undo.spec.ts`: edit position x → `ControlOrMeta+z` → disk x back to 0; edit again, write the file externally with x = 7, undo → `history-notice` contains `changed outside Zee Tool` and disk x stays 7 (RF5).
  - `render-dialog.spec.ts`: Toon cube, open the dialog, `instagram-post`, render → preview `naturalWidth` 1080; Save → `zee/renders/<id>-instagram-post.png` decodes to 1080×1080; `app-icon` → pixel (0,0) alpha 0; orientation: an object at y = 0.8 with the front preset has more non-background pixels in the top half.
  - `cli-render.spec.ts`: `node packages/cli/bin/zee-tool.mjs render sample-cube --preset instagram-post` in a tmp workspace → exit 0, PNG 1080×1080.
  - `phase-1-acceptance.spec.ts`: the phase gate in one test: toon cube → UI render 1080² PNG saved → CLI render of the same object → undo restores the previous material → CSG object renders.
- [ ] Steps: write the specs; run `pnpm --filter @zee-tool/app test:e2e` twice with `ZEE_CHROMIUM_PATH` set; a real app bug is reported precisely and the test marked `test.fixme` with the reason (do not fix app code). Report.

---

## Mapping to the master plan

1.1 → master 1.1 (+ the procedural schema from 1.10) · 1.2 → part of 1.2 (params) and the plugin follow-ups · 1.3 → 1.10 (geometry) · 1.4 → 1.9 · 1.5 → part of 1.5 · 1.6 → 1.2 + 1.3 · 1.7 → part of 1.5 · 1.8 → 1.4 · 1.9 → 1.8 + `zee-mesh` · 1.10 → 1.6 · 1.11 → 1.7 · 1.12 → acceptance.

## Verification (whole phase)

- `pnpm typecheck && pnpm test && pnpm build` green after every wave; `pnpm test:e2e` green after Task 1.12 (with `ZEE_CHROMIUM_PATH` locally, Playwright's own Chromium in CI).
- Manual: `pnpm dev`, open `toon-torus`, `csg-bracket`, `stripes-sphere` from the example workspace, render an Instagram post from the dialog, and `node packages/cli/bin/zee-tool.mjs render toon-torus --preset app-icon --workspace examples/zee` from the repo root.
