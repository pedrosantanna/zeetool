# Zee Tool Phase 8A: Cleanup and the System Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A workspace can hold several design systems and shared looks. An asset references a look with `look.use` and stores only its overrides. Editing the look file changes every asset that uses it in the viewport, in `zee-tool render` and in Home thumbnails. `validate` reports duplicate ids and missing looks. The Stage can draw the skeleton of a rigged object. The example content moves into test fixtures, and `examples/zee` becomes a copy of the template.

**Architecture:** A system is metadata, not a new path space. Every reference in a file stays relative to the file that holds it, and every protocol path stays relative to `zee/`. A system is the nearest ancestor folder holding a `system.json`. One Node-only index builder (`@zee-tool/engine/node`) walks the whole workspace and is shared by the dev server, the CLI and the ejected app. Schemas live in the Node-safe engine root: `system.json`, `*.look.json`, a deep-partial `lookRefSchema` without defaults, `applySharedLook`, object v4 and scene v2. Callers resolve `look.use` against the shared look before handing a file to the Stage, so the Stage itself never fetches. The rig overlay is a separate scene rendered after post-processing, so it never reaches the post chain or an export. No new app UI ships in 8A. The current app gets only the minimal changes it needs to keep working.

**Tech Stack:** three 0.187 (TSL, `three/webgpu` node materials), zod 4, chokidar 6, Vite 8 plugin API, playwright-core, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-systems-design.md` (sections 3, 5 and 6, Phase 8A). Original design: `docs/superpowers/specs/2026-11-24-zee-tool-design.md`.

## Global Constraints

- Every earlier constraint still applies: TSL node materials only (`ShaderMaterial` and `onBeforeCompile` stay forbidden, grep-tested), and English in code, comments, skills and docs.
- The engine root (`@zee-tool/engine`), `/mesh` and `/rig` stay Node-safe with no `three/webgpu` and no DOM. The new `@zee-tool/engine/node` entry may import `node:fs` and `node:path`, and nothing in the root, `/stage`, `/mesh` or `/rig` may import it. The app imports it only from `src/vite/` (Node side).
- engine and cli compile with `module: NodeNext`, so relative imports end in `.js`. The app aliases the engine to source. The cli consumes `dist/`, so run `pnpm --filter @zee-tool/engine build` before cli tests.
- **Paths.** Every reference stays relative to the file that holds it: `mesh.src`, `module`, scene `instances[].object`, `hdri`. Every protocol path (`/__zee/index`, events, `system` and `root` fields) is POSIX and relative to `zee/`. The workspace root system is `root: '.'`.
- **Ids.** Ids are unique per namespace across the whole workspace. Objects and scenes share one namespace (render and export file names derive from it). Looks have their own namespace, and so do systems. A look file's id must equal its file name without `.look.json`.
- **`look.use`** holds a look id, not a path, and resolves through the index across the whole workspace. Inheritance is one level deep: a look file holds a full look, never a `use`.
- **Versions.** Object files are `version: 4` and scene files are `version: 2`. Both migrations are identity apart from `version`. `parseObjectFile` accepts 1 to 4 and `parseSceneFile` accepts 1 to 2, while serializers always write the current version. Any other version gives a `SchemaError` whose first issue path is `version`. Look files and `system.json` start at `version: 1`. Every schema stays `.strict()`.
- **Schema docs.** Every schema change runs `pnpm docs:schema` twice (the second run must be byte-identical) and copies the regenerated references into `examples/zee/skills/`. The cli template is synced by its `prebuild`.
- **The look schema stays open for Phase 10's `surfaces`.** Do not add `surfaces`, `*.cast.json` or poses in 8A.
- **No new app UI.** The app resolves `look.use` before `Stage.setObject`/`setScene`, in `RenderView` and in thumbnails, and reloads tabs on `look-changed`. The Library stays as it is.
- `WorkspacePaths.objects` stays (e2e `createWorkspace`/`writeObject` and `eject.ts` use it), and the template keeps an `objects/` folder. Only the index stops depending on it.
- No state lives only in memory. Every app save goes through `commitObject`/`commitScene`, and history stays file-text based.
- Shared files owned by the controller: `packages/engine/src/index.ts`, `packages/engine/package.json` (`exports`), every `package.json` dependency list and `files` list. No new dependency is expected in 8A. Implementers do not commit and do not run `pnpm add` or `pnpm install`. They list the export lines they need in their report. Commit messages are given per task for the controller.
- Other agents may be editing `scripts/style-sheet.mjs`, `packages/app/e2e/*` and the style runtimes while 8A starts. Rebase on their commits before Task 8A.1 touches the first two.

## Review Focus

1. **Partial look references.** An override of one nested leaf (`{ use: 'flat', outline: { width: 2 } }`) must keep every sibling from the shared look, not reset it to a default. A ref whose `style` differs from the shared look's style must drop the shared `params`, because they belong to another style's catalogue. `background` is a leaf, so `'auto'` replaces `{ color, dark }` as a whole. → Task 8A.3 `look-ref.test.ts`: `keeps sibling leaves of a nested override`, `drops shared params when the ref changes style`, `replaces background as a whole`.
2. **Save round trip of a referencing file.** A PUT of an object with `look.use`, a Visual tab commit and an undo must keep `use` and store only the leaves that differ from the shared look, without expanding it into the file. → Task 8A.3 `compactLook keeps use and only differing leaves`; Task 8A.5 `workspacePlugin.test.ts` `PUT keeps look.use byte for byte` and `look-sharing.test.ts` `commit of an edited shared look writes only the changed leaf`.
3. **Nested layouts and excluded folders.** Entries several folders deep, the nearest-ancestor system, an invalid `system.json`, `renders/.thumbs`, `skills/` (which holds JSON examples), `app/` after eject, `node_modules` and dot-folders at any depth. → Task 8A.4 `node-workspace.test.ts`.
4. **Duplicate ids** across folders and systems: the same object id in two systems, an object and a scene sharing an id, two looks sharing an id. → Task 8A.4 `duplicateIds`; Task 8A.6 `validate reports each duplicate` and `resolveTarget errors on an ambiguous id`.
5. **Rig overlay leaking into output.** Bones must never appear in a PNG, video or GIF frame or a thumbnail, and never be outlined, bloomed or picked. → Task 8A.2 e2e `rig-overlay.spec.ts`: `renders are pixel-identical with the rig shown or hidden` and `picking ignores bones`.

## Waves

| Wave | Tasks (parallel within a wave, disjoint files) | Needs |
|---|---|---|
| A | 8A.1 example cleanup and fixtures · 8A.2 rig overlay | — |
| B | 8A.3 schemas: system, look file, look ref, object v4, scene v2, protocol types | 8A.1 (fixtures are rewritten to v4), 8A.2 (both touch `Stage.ts`) |
| C | 8A.4 `@zee-tool/engine/node`: one index builder | 8A.3 |
| D | 8A.5 dev server and minimal app adaptation · 8A.6 CLI: validate, ambiguity, `style --use`, shared paths | 8A.4 |
| E | 8A.7 templates and `init --template` | 8A.6 (both edit `packages/cli/src/index.ts`) |
| F | 8A.8 docs and skills · 8A.9 Phase 8A acceptance and `pack:check` | all |

---

### Task 8A.1: Example cleanup and fixtures

**Files:**
- Create (with `git mv` from `examples/zee/`): `packages/app/e2e/fixtures/workspace/` as a complete mini workspace:
  - `objects/`: `sample-cube.object.json`, `sample-cube.glb`, `toon-torus`, `hero-stylized`, `twisted-column`, `csg-bracket`, `stripes-sphere` and `runner-videogame` (`showcase` and `walk-cycle` reference the last two)
  - `objects/illustrations/box.object.json` and `box.model.js`
  - `scenes/showcase.scene.json` and `walk-cycle.scene.json`
  - `shaders/stripes.tsl.js` and `zee.config.ts`
  - empty `renders/` and `exports/` with `.gitkeep`
- Create: `packages/engine/test/fixtures/models/box.object.json` and `box.model.js` (copies of the illustration box), and `parts.object.json` and `parts.model.js`: a small model with three `userData.part` groups, `entry.delay` values `0`, `0.1` and `0.5`, and `motion: { entry: true, idle: true }`.
- Modify: `packages/app/e2e/helpers/workspace.ts:31`. Rename the constant to `FIXTURE_WORKSPACE` (path `packages/app/e2e/fixtures/workspace`) and keep `EXAMPLES` as a deprecated alias for one task. Update `copyExampleWorkspace` and every importer (`entry-motion.spec.ts`, `styles.spec.ts`, `phase-7-acceptance.spec.ts`, `cli-scene-render.spec.ts`).
- Modify: `scripts/style-sheet.mjs:127-130` reads `box.model.js` and `hero-stylized.object.json` from the fixture workspace.
- Modify: `packages/engine/test/model.test.ts:218-225` and `packages/engine/test/entry.test.ts:25,42,278`. Use `ILLUSTRATIONS → MODEL_FIXTURES` (`test/fixtures/models`), drop the 33/32 counts and the "whole reference library" test, and run the per-file loop over the fixtures.
- Rewrite: `packages/cli/test/examples.test.ts`.
- Delete: everything else under `examples/zee/objects/` and `examples/zee/scenes/`. Then make `examples/zee/` a byte copy of `packages/cli/template/` (skills included), with no example content of its own.
- Modify: `README.md` (media section: the screenshots stay committed images, and the regeneration command points at `packages/app/e2e/fixtures/workspace`), plus the skill text that names removed examples (`skills/zee-mesh`, `zee-scene`, `zee-shader`, `zee-character`, `zee-animate`, `skills/README.md`). Each mention is replaced by a pattern description or a fixture path. Mirror the result to `examples/zee/skills/`.
- Modify: `docs/REFERENCES.md` only where a row points at a deleted example path.

**Interfaces:**
- Produces: `export const FIXTURE_WORKSPACE: string` and `copyFixtureWorkspace(): Promise<Workspace>` (the renamed `copyExampleWorkspace`, same return shape) in `e2e/helpers/workspace.ts`.
- Consumes: `runValidate({ cwd, workspace })` from `packages/cli/src/commands/validate.ts` (unchanged signature).

- [ ] **Step 1: Write tests.**
  - `packages/cli/test/examples.test.ts` → `examples/zee validates clean`: `runValidate({ cwd: repo, workspace: 'examples/zee' })` returns `ok: true` and `problems: []`. Also `examples/zee matches the template`: every file under `packages/cli/template/` exists in `examples/zee/` with the same bytes, and `examples/zee/` has no extra files apart from `renders/.thumbs`.
  - `packages/cli/test/examples.test.ts` → `fixture workspace validates clean`: the same `runValidate` check on `packages/app/e2e/fixtures/workspace` gives `ok: true`, and every scene instance's object exists.
  - `packages/engine/test/model.test.ts` → `fixture models build in Node with meshes, finite bounds and a deterministic idle` (same assertions as the old per-file loop, over `MODEL_FIXTURES`).
  - `packages/engine/test/entry.test.ts` → `parts fixture finds three entry parts with delays [0, 0.1, 0.5]`, and the round-trip test runs over `MODEL_FIXTURES` (after 8A.3 it compares against re-serialized text, see 8A.3 Step 4).
- [ ] **Step 2: Move, delete and rewrite** as listed. Use `rg -n "examples/zee" packages scripts skills README.md docs/REFERENCES.md` to confirm the only hits left are the template-copy statement, `cli/test/examples.test.ts` and the `pnpm dev` docs.
- [ ] **Step 3: Run** `pnpm --filter @zee-tool/engine test -- model entry`, `pnpm --filter @zee-tool/engine build && pnpm --filter zee-tool test -- examples` and `pnpm --filter @zee-tool/app test:e2e -- entry-motion styles cli-scene-render` → PASS. `pnpm styles:sheet --style illustration` must still write its sheet.
- **Commit:** `chore(examples): move test content into fixtures, examples/zee mirrors the template`

---

### Task 8A.2: Rig overlay on the Stage

**Files:**
- Create: `packages/engine/src/rig/tree.ts` (Node-safe, three core only), exported from `src/rig/index.ts`.
- Create: `packages/engine/src/stage/rigOverlay.ts`, exported from `src/stage/index.ts`.
- Modify: `packages/engine/src/stage/Stage.ts`. `buildPlayer` (line 179) also returns the `RigInstance`. The object runtime keeps it. `renderFrame` (line 1118) renders the overlay after `post.render()`. `hideEditorHelpers` (line 1457) also hides the overlay. Add the public API below.
- Modify: `packages/engine/src/stage/rigLoader.ts` (no behaviour change; `RigInstance` gains a doc line pointing to `rigTree`).
- Create: `packages/engine/test/rigTree.test.ts`, `packages/engine/test/rigOverlay.test.ts`, `packages/app/e2e/rig-overlay.spec.ts`.

**Interfaces:**
- Consumes: `RigInstance { root; skinned; map; clips; problems }` (`stage/rigLoader.ts:11`), `HUMANOID_BONES`/`HumanoidBone` (`rig/types.ts`), the mannequin generator (`rig/mannequin.ts`) for test skeletons, and `isZeeHelper`/the `userData.zeeHelper` tag (`stage/zeeHelper.ts`).
- Produces:
  ```ts
  // rig/tree.ts (Node-safe)
  /** VRM 1.0 parent of each humanoid bone; hips -> null. */
  export const HUMANOID_PARENT: Readonly<Record<HumanoidBone, HumanoidBone | null>>
  export type RigBoneStatus = 'mapped' | 'unmapped' | 'problem'
  export interface RigTreeNode {
    name: string              // Bone.name
    parent: string | null     // nearest ancestor Bone's name
    depth: number             // 0 for root bones
    humanoid: HumanoidBone | null
    status: RigBoneStatus
    problems: string[]        // empty unless status === 'problem'
  }
  export interface RigTreeInput { root: Object3D; map: Partial<Record<HumanoidBone, string>> }
  /** Every Bone under root, depth first in child order. A bone is 'problem' when it is mapped to two slots
   *  ("mapped to leftHand and rightHand") or when its slot's nearest mapped HUMANOID_PARENT slot is not
   *  one of its ancestors ("leftHand is not under leftLowerArm"). */
  export function rigTree(input: RigTreeInput): RigTreeNode[]

  // stage/rigOverlay.ts (browser)
  export const RIG_OVERLAY_COLORS: { readonly mapped: '#3ea6ff'; readonly unmapped: '#a0a0a0'; readonly problem: '#ff5a4e' }
  export class RigOverlay {
    readonly scene: Scene                       // own scene; root tagged userData.zeeHelper = true
    setRig(rig: RigTreeInput | null): void      // rebuilds lines and joints, keeps visibility
    setVisible(visible: boolean): void
    get visible(): boolean
    get boneCount(): number
    /** Reads bone.matrixWorld into the line vertices and joint instance matrices (call after the pose update). */
    update(): void
    /** No-op when hidden or empty. Otherwise saves autoClear, sets autoClear = false, clearDepth(),
     *  render(scene, camera), then restores autoClear. */
    render(renderer: WebGPURenderer, camera: Camera): void
    dispose(): void
  }
  // Stage additions
  setRigVisible(visible: boolean): void
  get rigVisible(): boolean                     // default false
  get rigTree(): RigTreeNode[]                  // [] when the object has no rig, or in scene mode
  ```
- Rendering: lines are one `LineSegments` with a `position` and `color` attribute (one segment per bone with a parent bone, coloured by the child's status) and `LineBasicNodeMaterial({ vertexColors: true, depthTest: false, depthWrite: false })`. Joints are one `InstancedMesh(new OctahedronGeometry(1, 0), MeshBasicNodeMaterial({ depthTest: false, depthWrite: false }), boneCount)` with per-instance colour. The joint radius is `max(0.004, 0.012 × content bounding-box height)`, fixed at `setRig`. Only object mode shows the overlay in 8A. In scene mode `setRigVisible` is stored but draws nothing.

- [ ] **Step 1: Write failing tests.**
  - `rigTree.test.ts`:
    - `lists every mannequin bone depth first with parents`: the count equals the bones in the mannequin, the first node is `hips` with `parent: null` and `depth: 0`, and every non-root parent appears earlier in the list.
    - `marks humanoid bones mapped and extra bones unmapped`: a bone `tail` added under hips gives `status: 'unmapped'` and `humanoid: null`.
    - `flags a bone mapped to two slots`: map `leftHand` and `rightHand` to the same bone, and that node has `status: 'problem'` with the message `mapped to leftHand and rightHand`.
    - `flags a slot outside its parent chain`: map `leftHand` to the right hand bone, and you get `leftHand is not under leftLowerArm`.
    - `HUMANOID_PARENT covers every humanoid bone`: the keys equal `HUMANOID_BONES` and only `hips` is null.
  - `rigOverlay.test.ts` (Node, no GPU; it constructs objects only):
    - `builds one joint per bone and one segment per parented bone`.
    - `colours joints by status`: the instance colour of an unmapped bone equals `RIG_OVERLAY_COLORS.unmapped`.
    - `update follows the pose`: rotate `leftUpperArm` by 90° and call `update()`, and the `leftLowerArm` segment end moves by more than 1e-3.
    - `is tagged as an editor helper`: `isZeeHelper(overlay.scene.children[0])` is true.
    - `dispose releases geometry and materials`: the `dispose` spies are called once each.
  - `rig-overlay.spec.ts` (in-page Stage, same harness as `styles.spec.ts`):
    - `shows bones over the character`: a character object with `setRigVisible(true)` changes more than 0.5% of viewport pixels against `false`.
    - `renders are pixel-identical with the rig shown or hidden`: `renderImage` at 512×512 with the overlay shown and hidden gives equal pixels, and a one-second GIF gives equal first and last frames.
    - `picking ignores bones`: a click on a joint selects nothing new (Review Focus 5).
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine test -- rigTree rigOverlay` → FAIL.
- [ ] **Step 3: Implement.** The overlay is never added to `this.scene`, so `PostPipeline` (`post/pipeline.ts:232`), outlines and picking never see it. Call `overlay.update()` in `renderFrame` after the animation and pose step and before `post.render()`, then call `overlay.render(...)` after it, and only when `!this.exporting`. `hideEditorHelpers` adds the overlay's visibility to what it hides and restores. `dispose()` disposes it.
- [ ] **Step 4: Run** `pnpm --filter @zee-tool/engine test && pnpm typecheck` and `pnpm --filter @zee-tool/app test:e2e -- rig-overlay rig-problems character` → PASS.
- **Commit:** `feat(stage): rig overlay with mapped, unmapped and problem bones, and a Node-safe rigTree`

---

### Task 8A.3: Schemas for systems, look files, look references, object v4 and scene v2

**Files:**
- Create: `packages/engine/src/schema/system.ts`, `packages/engine/src/schema/lookFile.ts`, `packages/engine/src/workspace/systems.ts` (pure helpers over the index).
- Modify: `packages/engine/src/schema/look.ts` (ref schema, `applySharedLook`), `packages/engine/src/styles/catalog.ts:79` (`compactLook`), `packages/engine/src/schema/object.ts` (v4, `look: fileLookSchema`), `packages/engine/src/schema/scene.ts` (v2, `look: fileLookSchema`, and the camera object extracted as `cameraSpecSchema`), `packages/engine/src/schema/migrations.ts`, `packages/engine/src/workspace/protocol.ts`.
- Modify: `packages/engine/src/stage/Stage.ts` lines 568, 824, 941 and 966 (`resolveLook(file.look)` → `resolveFileLookForStage(file.look)`, see below).
- Modify: `scripts/gen-schema-docs.mjs` (a new job `skills/zee-style/references/system-schema.md` for `system.json` and `*.look.json`), then regenerate with `pnpm docs:schema` and copy to `examples/zee/skills/`.
- Rewrite to v4/v2 by parse and serialize (mechanical): the committed object and scene files in `packages/cli/template/`, `examples/zee/`, `packages/app/e2e/fixtures/workspace/` and `packages/engine/test/fixtures/models/`.
- Create: `packages/engine/test/look-ref.test.ts`, `packages/engine/test/schema-system.test.ts`, `packages/engine/test/schema-look-file.test.ts`, `packages/engine/test/workspace-systems.test.ts`. Modify `schema-object.test.ts` and `schema-scene.test.ts`. The tests that use `version: 4`/`version: 2` as the invalid example move to `99` (`rg -n "version: ?[34]|\"version\": ?[34]" packages/*/test`).

**Interfaces:**
- Consumes: `lookSchema`, `Look`, `resolveLook` (`schema/look.ts:80-140`), `compactStyleParams`, `getStyleDef`, `normalizeStyleId` (`styles/`), `ID_PATTERN`, `vec3Schema` (`schema/common.ts`).
- Produces:
  ```ts
  // schema/look.ts
  /** Deep partial of Look plus `use`; no defaults are filled. Strict at every level. Its keys are always lookSchema's keys plus 'use'. */
  export const lookRefSchema: z.ZodType<LookRef>
  export type LookRef = { use: string } & {
    style?: LookStyle; background?: LookBackground | 'auto'; shadow?: LookShadow
    light?: Partial<LookLight>; outline?: Partial<LookOutline>
    params?: Record<string, LookParamValue>; explode?: Partial<LookExplode>
  }
  export type FileLook = Look | LookRef
  /** Dispatches on `'use' in value`: lookRefSchema when present, else lookSchema (defaults filled). */
  export const fileLookSchema: z.ZodType<FileLook>
  export function isLookRef(look: FileLook | null | undefined): look is LookRef
  /** The shared look with the ref's leaves on top. Nested objects merge per leaf; background replaces as a whole;
   *  params merge per key unless ref.style differs from shared.style, in which case shared.params are dropped.
   *  The result has no `use` and passes lookSchema. */
  export function applySharedLook(ref: LookRef, shared: Look): Look
  /** For the Stage when no shared look was supplied: a Look as is, a LookRef applied on resolveLook({}). */
  export function resolveFileLookForStage(look: FileLook | undefined): Look | null

  // styles/catalog.ts
  /** Without shared: today's behaviour for a Look; a LookRef comes back unchanged except canonical key order.
   *  With a LookRef and shared: keeps `use` plus only the leaves whose value differs from applySharedLook({use}, shared);
   *  params are compared per key against the shared values (and against the style defaults when the style changes). */
  export function compactLook(look: FileLook, shared?: Look | null): FileLook

  // schema/lookFile.ts
  export const LOOK_FILE_SUFFIX = '.look.json'
  export const LOOK_FILE_VERSION = 1
  export interface LookFile { version: 1; id: string; name: string; description?: string; look: Look }
  export const lookFileSchema                    // strict; look is a full lookSchema (no `use`)
  export function parseLookFile(json: unknown, filePath: string): LookFile
  export function serializeLookFile(file: LookFile): string   // 2-space JSON + '\n', look through compactLook
  export function defaultLookFile(id: string, name: string, look?: Partial<Look>): LookFile

  // schema/system.ts
  export const SYSTEM_FILE_NAME = 'system.json'
  export const SYSTEM_FILE_VERSION = 1
  export type CameraSpec = SceneFile['camera']   // { projection, fov, position, target }
  export interface SystemFile {
    version: 1; id: string; name: string
    palette?: { colors: Record<string, string>; skin?: string[] }   // keys kebab-case, values #rrggbb
    cameras?: Record<string, CameraSpec>                             // keys kebab-case
    defaults?: { look?: string }                                     // a look id
  }
  export const systemFileSchema
  export function parseSystemFile(json: unknown, filePath: string): SystemFile
  export function serializeSystemFile(file: SystemFile): string

  // schema/scene.ts
  export const cameraSpecSchema                  // the existing inline camera object, unchanged defaults
  export const SCENE_FILE_VERSION = 2            // SceneFile.version: 2; look?: FileLook
  // schema/object.ts
  export const OBJECT_FILE_VERSION = 4           // ObjectFile.version: 4; look?: FileLook
  // schema/migrations.ts
  export function migrateObjectFile(json: Record<string, unknown>): Record<string, unknown>  // ... v3 -> v4: version only
  export function migrateSceneFile(json: Record<string, unknown>): Record<string, unknown>   // v1 -> v2: version only

  // workspace/protocol.ts (additive)
  export interface SystemIndexEntry { root: string; path: string; id: string | null; name: string | null; error: string | null }
  export interface LookIndexEntry { path: string; id: string | null; name: string | null; error: string | null; system: string | null; style: StyleId | null }
  // ObjectIndexEntry and SceneIndexEntry gain:
  //   system: string | null   // root of the nearest ancestor system ('.' for zee/), null when none
  //   look: string | null     // the look.use id, null when the file has no ref
  export interface WorkspaceIndex { systems: SystemIndexEntry[]; looks: LookIndexEntry[]; objects: ObjectIndexEntry[]; scenes: SceneIndexEntry[] }
  // WorkspaceEvent gains: | { type: 'look-changed'; path: string }   // add, change or unlink of a *.look.json

  // workspace/systems.ts (Node-safe, pure)
  export function nearestSystem(entryPath: string, systemRoots: readonly string[]): string | null
  export interface DuplicateId { namespace: 'asset' | 'look' | 'system'; id: string; paths: string[] }
  export function duplicateIds(index: WorkspaceIndex): DuplicateId[]      // sorted by namespace then id; paths sorted
  export function findLook(index: WorkspaceIndex, id: string): LookIndexEntry | undefined  // first valid entry with that id
  ```
- The controller adds to `src/index.ts`: `export * from './schema/system.js'`, `'./schema/lookFile.js'` and `'./workspace/systems.js'`.

- [ ] **Step 1: Write failing tests.**
  - `look-ref.test.ts`:
    - `parses a ref without filling defaults`: `fileLookSchema.parse({ use: 'flat', outline: { width: 2 } })` deep-equals its input.
    - `rejects an unknown key inside a ref` (`outline.colour`) with issue path `['outline', 'colour']`.
    - `rejects use inside a look file` (`lookFileSchema` with `look.use`).
    - `lookRefSchema keys are lookSchema keys plus use` (guards the future `surfaces` field).
    - `keeps sibling leaves of a nested override`: a shared look with `outline { enabled: true, width: 1.25, crease: 35, color: '#112233' }` and a ref with `{ outline: { width: 2 } }` give `outline { enabled: true, width: 2, crease: 35, color: '#112233' }`.
    - `drops shared params when the ref changes style`: shared `style: 'toon'` with `params { 'material.bands': 4 }` and a ref with `style: 'grain'` give a result with no `material.bands`.
    - `replaces background as a whole`: shared `{ color, dark }` and ref `'auto'` give `'auto'`.
    - `compactLook keeps use and only differing leaves`: `compactLook({ ...applySharedLook({ use: 'flat' }, shared), use: 'flat', outline: { ...shared.outline, width: 3 } }, shared)` deep-equals `{ use: 'flat', outline: { width: 3 } }`.
    - `compactLook without shared leaves a ref unchanged`.
    - `resolveFileLookForStage applies a ref on the default look`.
  - `schema-system.test.ts`:
    - `parses a full system`: palette, two skin tones, `cameras.iso` and `defaults.look`.
    - `fills camera defaults`.
    - `rejects palette colour "red"`.
    - `rejects version 2 with issues[0].path "version"`.
    - `round-trips byte for byte`.
  - `schema-look-file.test.ts`:
    - `parses a minimal look file and fills the look`.
    - `serializes params compacted against the style defaults`.
    - `round-trips byte for byte`.
  - `schema-object.test.ts`:
    - `migrates a v3 file to v4 losslessly`.
    - `accepts look.use`.
    - `rejects version 99 with issues[0].path "version"`.
    - `serializeObjectFile writes version 4 and keeps a ref as written`.
  - `schema-scene.test.ts`:
    - `migrates v1 to v2`.
    - `accepts look.use`.
    - `writes version 2`.
  - `workspace-systems.test.ts`:
    - `nearestSystem picks the deepest ancestor`: roots `['.', 'brand', 'brand/web']` and `'brand/web/objects/a.object.json'` give `'brand/web'`.
    - `nearestSystem returns null without roots`.
    - `duplicateIds groups objects and scenes in one namespace`.
    - `duplicateIds keeps looks separate`: a look and an object both called `hero` are not duplicates.
    - `ignores invalid entries (id null)`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine test -- look-ref schema-system schema-look-file schema-object schema-scene workspace-systems` → FAIL.
- [ ] **Step 3: Implement.** Write `lookRefSchema` by hand, one optional field per `lookSchema` field with no `.default()`, `.strict()` at each level, and the same `.describe()` text plus "(override)". `style` keeps the `plush → felt` preprocess. The index entry fields `system` and `look` are declared here and filled by 8A.4. Until then the app and CLI builders set `system: null`, `look: null`, `systems: []` and `looks: []`, so typecheck passes.
- [ ] **Step 4: Rewrite the committed files** to v4/v2 by parse and serialize, then make the round-trip tests in `entry.test.ts` and the fixture tests compare against `serialize(parse(raw))` of the rewritten file. Run `pnpm docs:schema` twice and copy the references into `examples/zee/skills/`.
- [ ] **Step 5: Run** `pnpm typecheck && pnpm --filter @zee-tool/engine test && pnpm --filter @zee-tool/engine build && pnpm --filter zee-tool test && pnpm --filter @zee-tool/app test` → PASS.
- **Commit:** `feat(schema): system.json, look files, look.use references; object v4, scene v2`

---

### Task 8A.4: `@zee-tool/engine/node`, one index builder

**Files:**
- Create: `packages/engine/src/node/index.ts` and `packages/engine/src/node/workspace.ts`.
- Controller: `packages/engine/package.json` `exports["./node"] = { types: "./dist/node/index.d.ts", import: "./dist/node/index.js" }`.
- Modify: `packages/app/vite.config.ts:8-11` and `packages/app/vitest.config.ts` (alias `'@zee-tool/engine/node'` → `../engine/src/node/index.ts`, placed before `'@zee-tool/engine'`). `packages/app/tsconfig.node.json` needs no new `include`; check that `pnpm --filter @zee-tool/app build:node` resolves the export.
- Create: `packages/engine/test/node-workspace.test.ts`.

**Interfaces:**
- Consumes: `parseObjectFile`, `parseSceneFile`, `parseLookFile`, `parseSystemFile`, `nearestSystem`, `isLookRef`, the suffix constants and `SchemaError` (engine root).
- Produces:
  ```ts
  export class WorkspaceNotFoundError extends Error   // same message as cli/src/workspace/paths.ts today
  export const INDEX_EXCLUDED_ROOT_DIRS: readonly ['renders', 'exports', 'skills', 'app']
  export function pathsFor(root: string): WorkspacePaths
  /** Explicit path, else <cwd>/zee, else walk up the parents, stopping after the folder that contains .git. */
  export function resolveWorkspace(cwd: string, explicit?: string): WorkspacePaths
  export interface WorkspaceScan { systems: string[]; looks: string[]; objects: string[]; scenes: string[] }  // POSIX, relative to root, sorted
  /** Walks the whole root. It skips INDEX_EXCLUDED_ROOT_DIRS at the top level only, node_modules and names
   *  starting with '.' at any depth, and does not follow symlinks. */
  export function scanWorkspace(root: string): Promise<WorkspaceScan>
  /** Parses every file found. Invalid files become entries with error set. Each entry gets `system` from nearestSystem
   *  (systems with an invalid system.json still count as roots), and objects and scenes get `look` from a valid look.use. */
  export function buildIndex(ws: WorkspacePaths): Promise<WorkspaceIndex>
  /** id -> Look of every valid look file. When an id is duplicated the first path wins (validate reports the duplicate). */
  export function readSharedLooks(ws: WorkspacePaths, index: WorkspaceIndex): Promise<Map<string, Look>>
  ```

- [ ] **Step 1: Write failing tests** in `node-workspace.test.ts`, on temp folders built per test:
  - `indexes objects and scenes at any depth`: `objects/a.object.json`, `brand/web/props/b.object.json` and `brand/shots/s.scene.json` are all found.
  - `assigns the nearest system`: `zee/system.json` and `zee/brand/system.json` give `a → '.'` and `b → 'brand'`, and `systems` lists both, sorted by root.
  - `null system without any system.json`.
  - `an invalid system.json is an entry with error and still a root`.
  - `skips renders, exports, skills and app at the top level only`: a `brand/renders/x.object.json` is indexed, while `renders/.thumbs/y.object.json`, `skills/zee-object/z.object.json` and `app/fixture.object.json` are not.
  - `skips node_modules and dot-folders at any depth`.
  - `indexes look files with id, style and system`.
  - `sets look on entries that reference one`.
  - `sorts every list by path`.
  - `resolveWorkspace finds zee/ in a parent and stops at .git`. This test moves from `cli/test/paths.test.ts`, which then only checks the re-export.
  - `readSharedLooks skips invalid look files`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine test -- node-workspace` → FAIL.
- [ ] **Step 3: Implement**, then add a guard test to `packages/engine/test/no-shadermaterial.test.ts` or a sibling file: `no root, stage, mesh or rig source imports ./node or node:fs` (grep over `src/` excluding `src/node/`).
- [ ] **Step 4: Run** `pnpm --filter @zee-tool/engine test && pnpm --filter @zee-tool/engine build && pnpm typecheck` → PASS.
- **Commit:** `feat(engine): @zee-tool/engine/node with one workspace index builder`

---

### Task 8A.5: Dev server and minimal app adaptation

**Files:**
- Modify: `packages/app/src/vite/workspacePlugin.ts`. Import `buildIndex` from `@zee-tool/engine/node`. PUT validation (line 154) extends to `*.look.json` and `system.json` (the basename). `toEvent` (line 89) adds `look-changed`. Delete `packages/app/src/vite/workspaceIndex.ts`.
- Create: `packages/app/src/workspace/looks.ts`.
- Modify: `packages/app/src/App.tsx` (one `SharedLooks` per app, `setIndex` on every index refresh, look-changed handling at line 235), `packages/app/src/components/Viewport.tsx:315`, `packages/app/src/scene/SceneViewport.tsx:144`, `packages/app/src/components/inspector/PresetPreview.tsx:144` and `packages/app/src/RenderView.tsx:88-135` (resolve before `setObject`/`setScene`), `packages/app/src/home/thumbRender.ts:45-70` (resolve before render; `dependencies` adds the look file), `packages/app/src/components/inspector/ObjectTabs.tsx:124-133` and `SceneTabs.tsx:34-70` (edit the resolved look, commit through `compactLook`).
- Modify tests: `packages/app/test/workspacePlugin.test.ts` and `packages/app/test/homeThumbnails.test.ts`. Create `packages/app/test/look-sharing.test.ts`.

**Interfaces:**
- Consumes: `buildIndex` (8A.4), `parseLookFile`, `serializeLookFile`, `parseSystemFile`, `serializeSystemFile`, `LOOK_FILE_SUFFIX`, `SYSTEM_FILE_NAME`, `applySharedLook`, `compactLook`, `isLookRef` and `findLook` (8A.3).
- Produces:
  ```ts
  // app/src/workspace/looks.ts
  export interface SharedLooks {
    setIndex(index: WorkspaceIndex): void
    pathOf(id: string): string | null            // via findLook
    get(id: string): Promise<Look | null>        // fetches and parses the look file; cached by path
    invalidate(path: string): void
  }
  export function createSharedLooks(deps?: { fetchText(path: string): Promise<string | null> }): SharedLooks
  export interface ResolvedFileLook<T> { file: T; shared: Look | null; problem: string | null }
  /** A file without a ref comes back as is. A ref with a known look gets file.look = applySharedLook(ref, shared).
   *  A ref with an unknown look gets file.look = resolveFileLookForStage(ref) and problem = `look.use: no look "<id>" in the workspace`. */
  export function resolveFileLook<T extends { look?: FileLook }>(file: T, looks: SharedLooks): Promise<ResolvedFileLook<T>>
  // thumbRender.ts
  export function createThumbnailDeps(thumbnailer: OffscreenThumbnailer, looks: SharedLooks): ThumbnailDeps
  ```
- Behaviour:
  - PUT of a `*.look.json` stores `serializeLookFile(parseLookFile(json, tail))`, and PUT of `system.json` stores `serializeSystemFile(parseSystemFile(...))`. Both answer 422 `{ error }` on a `SyntaxError` or `SchemaError`, as objects and scenes do today.
  - `toEvent` maps add, change and unlink of `*.look.json` to `{ type: 'look-changed', path }`. `system.json` changes stay `index-changed`.
  - On `look-changed`, the app calls `looks.invalidate(path)`, then for every open tab whose index entry has `look === <id of that path>`, bumps `externalChange` and calls `loadFile`. The look id comes from the index before and after the refresh, so a rename also reloads.
  - The viewport shows `problem` where the material report problems are shown today (no new component). `RenderView` throws `problem` as a render error, so `zee-tool render` exits non-zero.
  - Visual tab: `value` is the resolved look. `commit` and `reload` write `compactLook({ ...edited, use: ref.use }, shared)` when the file holds a ref, and the edited look as today otherwise. The live `stage.setLook` receives the resolved look.

- [ ] **Step 1: Write failing tests.**
  - `workspacePlugin.test.ts`:
    - `index lists systems and looks` (temp workspace with two systems and one look).
    - `PUT a look file canonicalizes it`.
    - `PUT a look file with an unknown key answers 422`.
    - `PUT system.json validates it`.
    - `PUT keeps look.use byte for byte`: body `{ ..., look: { use: 'flat', outline: { width: 2 } } }` is stored with the same `look` text.
    - `emits look-changed for a look file and index-changed for system.json`.
  - `look-sharing.test.ts`:
    - `resolveFileLook applies the shared look`.
    - `resolveFileLook reports an unknown look`.
    - `invalidate refetches`.
    - `commit of an edited shared look writes only the changed leaf`: drive the `ObjectVisualTab` commit path with a stub `onCommit` and change `outline.width` to 3, and the committed `look` deep-equals `{ use: 'flat', outline: { width: 3 } }`.
  - `homeThumbnails.test.ts`:
    - `thumbnail key changes when the look file changes`: `dependencies` of an object with `look.use` includes the look path, and a different look text gives a different `thumbKey`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app test` → FAIL.
- [ ] **Step 3: Implement.** Keep the Library, Home and the inspector layout unchanged.
- [ ] **Step 4: Run** `pnpm --filter @zee-tool/app test && pnpm typecheck && pnpm --filter @zee-tool/app build:node`, then `pnpm --filter @zee-tool/app test:e2e -- styles home undo illustration-look` → PASS.
- **Commit:** `feat(app): serve and validate look and system files, resolve look.use, reload on look-changed`

---

### Task 8A.6: CLI: validate, ambiguous ids, `style --use`, shared workspace paths

**Files:**
- Modify: `packages/cli/src/workspace/paths.ts` (it now only re-exports `pathsFor`, `resolveWorkspace`, `buildIndex` and `WorkspaceNotFoundError` from `@zee-tool/engine/node`), `packages/cli/src/commands/validate.ts`, `packages/cli/src/commands/render.ts:95-103` (`resolveTarget`), `packages/cli/src/commands/style.ts`, `packages/cli/src/commands/eject.ts:50-70` (ejected `vite.config.ts` uses `pathsFor`), and `packages/cli/src/index.ts` (the `style` flags and usage text).
- Modify tests: `packages/cli/test/validate.test.ts`, `render.test.ts`, `style.test.ts`, `eject.test.ts` and `paths.test.ts`.

**Interfaces:**
- Consumes: `buildIndex`, `readSharedLooks`, `pathsFor` (8A.4), `duplicateIds`, `findLook`, `isLookRef`, `applySharedLook` and `compactLook` (8A.3).
- Produces:
  ```ts
  // validate.ts
  export interface ValidateResult { ok: boolean; problems: ValidateProblem[]; objects: number; scenes: number; looks: number; systems: number }
  // New problems (path = the file's workspace path, as today):
  //   `duplicate id "<id>" (also <other paths, comma separated>)`, once per path of each DuplicateId
  //   `look.use: no look "<id>" in the workspace`
  //   `<path>: id "<id>" does not match the file name`      (look files)
  //   `defaults.look: no look "<id>" in the workspace`       (system.json)
  //   look and system parse errors, from the index entries
  // render.ts
  /** Unchanged for paths. An id that matches more than one object or scene throws
   *  RenderUsageError(`Ambiguous id "<id>": <path1>, <path2>. Pass a path instead.`) */
  export function resolveTarget(ws, index, target, cwd?, sceneOnly?): ResolvedTarget
  // style.ts
  export interface StyleOptions { cwd; workspace?; target: string; style?: string; use?: string; keepOverrides?: boolean; adapt?; dryRun? }
  ```
- `style` behaviour:
  - Exactly one of `--style` or `--use` is given, otherwise `RenderUsageError('Pass --style <id> or --use <look>, not both')` (or `'… one of …'` when neither is given).
  - `--use <id>` writes `look: { use: id }`. With `--keep-overrides` it writes `compactLook({ ...currentResolved, use: id }, shared)` instead, keeping the local leaves that differ.
  - An unknown look throws, listing the valid look ids.
  - `--style <id>` on a file holding a ref writes `style` into the ref and drops the ref's `params`.
  - Changes print as today (`look: … -> …`).
- CLI flags: `--use <look>` and `--keep-overrides` on `style`. Usage line: `zee-tool style <id|path> (--style <id> | --use <look> [--keep-overrides]) [--adapt] [--dry-run]`.

- [ ] **Step 1: Write failing tests.**
  - `validate.test.ts`:
    - `reports each duplicate` (same object id in `objects/` and `brand/objects/`, so 2 problems, each naming the other path).
    - `reports an object and a scene sharing an id`.
    - `reports a missing look`.
    - `reports a look file whose id does not match its name`.
    - `reports defaults.look that does not exist`.
    - `counts looks and systems`.
    - `a workspace with two systems and a shared look is ok`.
  - `render.test.ts`:
    - `resolveTarget errors on an ambiguous id`, with the message listing both paths.
    - `resolveTarget still accepts a path when the id is ambiguous`.
  - `style.test.ts`:
    - `--use writes a bare ref`.
    - `--use --keep-overrides keeps differing leaves`.
    - `--use with an unknown look lists valid ids`.
    - `--style and --use together is a usage error`.
    - `--style on a ref sets style and drops params`.
    - `--dry-run writes nothing`.
  - `eject.test.ts`:
    - `ejected vite config imports pathsFor from @zee-tool/engine/node`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/engine build && pnpm --filter zee-tool test` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm --filter zee-tool test && pnpm typecheck`, then `pnpm --filter @zee-tool/app test:e2e -- cli-render eject` → PASS.
- **Commit:** `feat(cli): validate duplicate ids and missing looks, ambiguous targets, style --use`

---

### Task 8A.7: Templates and `init --template`

**Files:**
- Create: `packages/cli/template/system.json` (`{ "version": 1, "id": "workspace", "name": "Workspace" }`). The blank template's workspace is the default system.
- Create: `packages/cli/templates/illustration-system/`, an overlay copied on top of the blank template, holding a nested system folder `illustration/`:
  - `illustration/system.json`: id `illustration`, palette with 6 colours and 4 skin tones, cameras `iso`, `front`, `low-wide` and `portrait`, and `defaults.look: "flat-vector"`
  - `illustration/guidelines.md` (a skeleton of headings for proportions, shape language, face, palette, line and camera, each with one sentence of instruction to the agent)
  - `illustration/references/README.md` (what to put there and the licence note)
  - `illustration/looks/flat-vector.look.json` (style `illustration`) and `illustration/looks/outline-fill.look.json` (style `lineart`)
  - `illustration/objects/badge.object.json` (a primitive with `look: { use: 'flat-vector' }`)
- Modify: `packages/cli/src/commands/init.ts`, `packages/cli/src/index.ts` (`--template`), and `examples/zee/` (copy the new `system.json` so it still mirrors the template).
- Controller: add `"templates"` to `packages/cli/package.json` `files`.
- Modify tests: `packages/cli/test/init.test.ts`, `packages/cli/test/examples.test.ts` (the template-mirror test now includes `system.json`).

**Interfaces:**
- Produces:
  ```ts
  export const INIT_TEMPLATES = ['blank', 'illustration-system'] as const
  export type InitTemplate = (typeof INIT_TEMPLATES)[number]
  export interface InitOptions { cwd: string; eject?: boolean; force?: boolean; template?: InitTemplate }   // default 'blank'
  ```
  An unknown `--template` value is a usage error listing `INIT_TEMPLATES`. The overlay is copied after the base, so overlay files win.

- [ ] **Step 1: Write failing tests** in `init.test.ts`:
  - `blank template has a root system.json`.
  - `illustration-system adds a nested system with two looks`: `buildIndex` gives systems `['.', 'illustration']`, looks `flat-vector` and `outline-fill` with `system: 'illustration'`, and `badge` with `system: 'illustration'` and `look: 'flat-vector'`.
  - `illustration-system validates clean` (`runValidate` gives `ok: true`).
  - `rejects an unknown template`.
- [ ] **Step 2: Run** `pnpm --filter zee-tool test -- init examples` → FAIL, then implement, then → PASS.
- **Commit:** `feat(cli): zee-tool init --template blank|illustration-system`

---

### Task 8A.8: Docs and skills

**Files:**
- Modify: `CLAUDE.md`:
  - Conceptual model: add System, Look and Group, keep Character as the 8A definition, and add a sentence that character styles (`*.cast.json`) and poses arrive in Phases 10 and 11.
  - Repository layout: the `@zee-tool/engine/node` entry and its rule, and the fixture workspace.
  - Data flow: `look.use`.
  - Commands: `init --template` and `style --use`.
  - The `examples/zee` statement.
- Modify: `skills/zee-object/SKILL.md` (object v4, `look.use`, ids unique per workspace, files may live in any folder of a system).
- Modify: `skills/zee-style/SKILL.md` (systems: when to create one, what `system.json`, `guidelines.md` and `references/` hold, read them before modelling, creating a look file, `zee-tool style --use`, and editing the look versus the asset).
- Mirror every edited skill to `examples/zee/skills/` and run `pnpm --filter zee-tool build` (prebuild sync).
- Modify: `docs/superpowers/specs/2026-11-27-systems-design.md` only if an 8A decision changed during implementation (record it in section 5, marked).

- [ ] **Step 1:** `pnpm --filter zee-tool test -- template-skills` and `pnpm --filter @zee-tool/engine test -- schema-docs` → PASS (copies in sync, generated references current).
- **Commit:** `docs: systems, looks and look.use in CLAUDE.md, zee-object and zee-style`

---

### Task 8A.9: Phase 8A acceptance and `pack:check`

**Files:**
- Create: `packages/app/e2e/phase-8a-acceptance.spec.ts`.
- Modify: `packages/app/e2e/helpers/workspace.ts` (add `writeLook(ws, rel, file)` and `writeSystem(ws, rel, file)`, write v4 objects, and remove the `EXAMPLES` alias left by 8A.1).
- Modify: `scripts/pack-check.mjs` (after `init` and `validate`, run `init --template illustration-system --force` in a second temp folder and `validate`, both exit 0).

**Interfaces:**
- Consumes: everything above, through the CLI and the dev server only (agents act through files and the CLI, never the DOM; this spec checks the app the same way the existing acceptance specs do).

- [ ] **Step 1: Write the spec** (one dev server, temp workspace made with `init --template illustration-system`, plus a second system `brand/` with `system.json` and an object `brand/objects/cube.object.json` using `look: { use: 'flat-vector' }`):
  - `index reports two systems and the shared look`: `GET /__zee/index` gives `systems` roots `['.', 'brand', 'illustration']`, and both assets have `look: 'flat-vector'`.
  - `editing the look file changes every asset that uses it`: render `badge` and `cube` with `zee-tool render --preset <smallest png>`, change `flat-vector.look.json` `background` to `{ color: '#ffcc00', dark: '#664400' }`, render again, and both PNGs differ (more than 5% of pixels) while an asset without a ref renders identically.
  - `an open tab reloads on look-changed`: open `badge` in the app, write the look file, and the viewport's background pixel matches `#ffcc00` within tolerance without a page reload.
  - `home thumbnail refreshes after a look edit`: the thumb key for `badge` changes.
  - `validate reports a duplicate id and a missing look`: add `brand/objects/badge.object.json` and an object with `look.use: 'nope'`. `zee-tool validate` exits 1, and stderr contains `duplicate id "badge"` twice and `no look "nope"`.
  - `render rejects an ambiguous id and accepts the path`.
  - `undo restores a ref after a Visual edit`: change outline width in the Visual tab, press `Cmd+Z`, and the file text equals the original.
- [ ] **Step 2: Run** `pnpm typecheck && pnpm test`, `pnpm test:e2e` (the full suite) and `pnpm pack:check` → PASS. Report the timings of `phase-8a-acceptance.spec.ts`.
- **Commit:** `test(e2e): Phase 8A acceptance, systems and shared looks end to end`

---

## Decisions this plan takes (not in the roadmap)

- `look.use` holds a **look id** resolved workspace-wide through the index, not a relative path. Ids are unique per namespace (assets, looks, systems), so the id is unambiguous once `validate` passes. Any system's look may be used; there is no cross-system restriction in 8A.
- Index entries also carry `look` (the referenced id), so the app knows which tabs and thumbnails a look edit touches without reading every file.
- The workspace root system is `root: '.'`. Excluded folders (`renders`, `exports`, `skills`, `app`) apply only at the top level. `node_modules` and dot-folders are skipped at any depth. Symlinks are not followed.
- `system.json` `defaults.look` is not applied implicitly at render time. It is the default for `zee-tool style --use` in skills and for new assets an agent creates, so an asset without a `look` still renders exactly as before. `cameras` are data for skills, 8B and Phase 10. Nothing consumes them in 8A apart from validation.
- An unknown `look.use` degrades in the viewport (overrides on the default look, with a visible problem) and fails in `zee-tool render`.
- The rig overlay shows in object mode only. A bone is a "problem" when it is mapped twice or sits outside its VRM parent chain. String problems such as missing bones stay in `RigInstance.problems` because they have no bone to colour.
- `illustration-system` is an overlay that adds a nested `illustration/` system to the blank workspace, so a fresh workspace already has two systems.
