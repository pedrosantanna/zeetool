# Zee Tool Phase 2 — Scenes, Lighting, Timeline, Video and GIF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose several objects into a scene with lighting, an environment, post-processing and a keyframed timeline, edit it in the app, and export it as an image, an MP4/WebM video or a GIF from the UI and the CLI.

**Architecture:** A new `*.scene.json` file type references object files by relative path. Pure, Node-safe pieces (scene schema, timeline evaluation, lighting and video preset data) live in the engine root; GPU pieces (light rigs, environments, post pipeline, scene mode on the Stage, video/GIF encoding) live behind `@zee-tool/engine/stage`. The app opens scenes in tabs with a selection gizmo, scene drawer sections and a timeline panel; the CLI renders scenes and videos through the existing `?render=` view.

**Tech Stack:** three 0.187 (`PMREMGenerator`, `RoomEnvironment`, `HDRLoader`, `PostProcessing`, TSL display nodes `BloomNode`, `FilmNode`, `PixelationPassNode`, `TransformControls`), mediabunny 1.66 (MPL-2.0, WebCodecs muxing), gifenc 1.0 (MIT), React 19, Base UI, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-24-zee-tool-design.md` (sections 5, 6, 7, 10). Master plan: `docs/superpowers/plans/2026-11-24-zee-tool-implementation.md`, Phase 2 table.

## Global Constraints

- Every Phase 0 and Phase 1 constraint still applies (TSL only, Node-safe engine root, NodeNext `.js` imports in engine/cli, English, REFERENCES rows, controller owns `index.ts`, `package.json` dependencies and exports, `docs/REFERENCES.md`; implementers never commit or install).
- Scene files are `zee/scenes/<id>.scene.json`, `version: 1`, `.strict()` objects; instance `object` paths are relative to the scene file (`../objects/hero.object.json`).
- No downloaded assets: environments are procedural (`studio` = three's `RoomEnvironment`, `sky` = TSL gradient) or a user-provided `.hdr`/`.exr` path in the workspace.
- Times are seconds (floats); rotations in degrees; colors `#rrggbb`.
- Video: H.264 (`avc`) in MP4 or VP9 in WebM via WebCodecs + mediabunny. When the browser cannot encode the requested codec the render fails with `This browser cannot encode <codec>; use a WebM preset or Google Chrome`. GIF via gifenc.
- Rendering a frame for export goes through `Stage.renderFrame()` so post-processing is included in images, videos and GIFs.

## Review Focus

1. A scene whose instance points at a missing or invalid object file opens, renders the other instances, and shows a per-instance error (`Missing object: <path>` or the schema message) without breaking the scene. → Task 2.6 report test; Task 2.13 `scene-errors.spec.ts`.
2. Keyframe evaluation at and around boundaries: before the first key holds the first value, after the last holds the last, `loop: true` wraps, `step` holds until the next key, duplicate times keep the later key. → Task 2.2 tests.
3. Exporting a video must produce exactly `round(duration × fps)` frames whose content follows the timeline deterministically, independent of real-time playback and frame rate of the screen. → Task 2.4 tests (frame scheduling) and Task 2.13 `video.spec.ts`.
4. An agent editing the scene file while the user drags the gizmo: the disk version wins at gesture end, as with object transforms. → Task 2.7 test; Task 2.13.
5. An unsupported codec in the current browser yields the exact message from Global Constraints and leaves the dialog usable. → Task 2.4 test with a stub `VideoEncoder`; Task 2.12 component test.

## Waves

| Wave | Tasks (parallel within a wave) |
|---|---|
| A | 2.1 scene schema + index/events · 2.2 timeline evaluation · 2.3 lighting + environments · 2.4 video presets + encoders · 2.5 post pipeline |
| B | 2.6 Stage scene mode |
| C | 2.7 app scene tabs · 2.8 CLI scene/video render · 2.9 zee-scene skill + examples |
| D | 2.10 scene drawer sections · 2.11 timeline panel · 2.12 render dialog video/GIF |
| E | 2.13 Phase 2 e2e acceptance |

---

### Task 2.1: Scene schema, workspace index and events

**Files:**
- Create: `packages/engine/src/schema/scene.ts`, `packages/engine/test/schema-scene.test.ts`
- Modify: `packages/engine/src/workspace/protocol.ts` (scenes in the index, scene events), `packages/cli/src/workspace/paths.ts` (`buildIndex` scenes), `packages/cli/src/commands/validate.ts` (scenes), `packages/app/src/vite/workspaceIndex.ts`, `packages/app/src/vite/workspacePlugin.ts` (scene PUT validation, scene events) and their tests

**Interfaces:**
- Produces (Node-safe, root):
  ```ts
  export const SCENE_FILE_SUFFIX = '.scene.json'
  export const LIGHTING_PRESETS_IDS = ['studio', 'softbox', 'rim', 'flat', 'dramatic', 'outdoor', 'none'] as const
  export type LightingPresetId = (typeof LIGHTING_PRESETS_IDS)[number]
  export type EnvironmentKind = 'studio' | 'sky' | 'hdri' | 'none'
  export type PostEffect =
    | { kind: 'bloom'; strength: number; radius: number; threshold: number }
    | { kind: 'vignette'; amount: number; softness: number }
    | { kind: 'colorGrade'; exposure: number; contrast: number; saturation: number }
    | { kind: 'pixelate'; size: number }
    | { kind: 'grain'; amount: number }
  export type Ease = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'step'
  export interface Keyframe { t: number; value: number | Vec3; ease: Ease }
  export interface Track { target: string; keys: Keyframe[] }   // target grammar below
  export interface SceneInstance { id: string; object: string; transform: Transform; materials?: MaterialSpec[]; visible: boolean }
  export interface SceneFile {
    version: 1; id: string; name: string
    instances: SceneInstance[]
    camera: { projection: Projection; fov: number; position: Vec3; target: Vec3 }
    lighting: { preset: LightingPresetId; intensity: number; rotation: number }
    environment: { kind: EnvironmentKind; hdri?: string; intensity: number; background: 'environment' | 'color' | 'transparent'; color: string; blur: number }
    post: { effects: PostEffect[] }
    timeline: { duration: number; fps: 24 | 30 | 60; loop: boolean; tracks: Track[] }
  }
  export function parseSceneFile(json: unknown, filePath: string): SceneFile
  export function serializeSceneFile(file: SceneFile): string     // 2-space, trailing newline, key order as the interface
  export function defaultSceneFile(id: string, name: string): SceneFile
  export const TRACK_TARGET_PATTERN   // ^(instance:[a-z0-9][a-z0-9-]*\.(position|rotation|scale)|camera\.(position|target|fov)|lighting\.(rotation|intensity)|environment\.intensity)$
  // protocol.ts additions
  export interface SceneIndexEntry { path: string; id: string | null; name: string | null; error: string | null; instances: number }
  export interface WorkspaceIndex { objects: ObjectIndexEntry[]; scenes: SceneIndexEntry[] }
  export type WorkspaceEvent = … | { type: 'scene-changed'; path: string } | { type: 'scene-removed'; path: string }
  ```
- Defaults (`defaultSceneFile` and zod defaults): `instances: []`; camera `perspective`, fov 45, position `[3, 2.2, 3]`, target `[0, 0.5, 0]`; lighting `studio`, 1, 0; environment `studio`, intensity 1, background `color`, color `#1e1e1e`, blur 0.4; post `{ effects: [] }`; timeline duration 4, fps 30, loop true, tracks `[]`. Ranges: fov 10–120, duration 0.1–600, intensity 0–10, blur 0–1, post params per kind (bloom strength 0–3, radius 0–1, threshold 0–1; vignette amount 0–1, softness 0–1; colorGrade exposure −5–5, contrast 0–2, saturation 0–2; pixelate size 1–64 integer; grain amount 0–1). Instance ids are kebab-case and unique; track keys must have `t` within `[0, duration]` and a `value` type matching the target (vector for position/rotation/scale/camera position/target, number otherwise) — violations are schema errors with a path into `timeline.tracks.<i>`.

- [ ] **Step 1: Write failing tests**: defaults round-trip; duplicate instance id rejected (`instances.1.id`); bad track target `instance:hero.color` rejected; key `t` past duration rejected; number value on a position track rejected; unknown top-level key rejected; `buildIndex` lists scenes with instance counts and errors; `runValidate` reports `missing object: ../objects/x.object.json` for a scene instance whose object file is absent; plugin: PUT of an invalid scene → 422, valid → canonical text, a new scene file emits `scene-changed`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** engine, cli and app tests → PASS. Report the root export line (`export * from './schema/scene.js'`).

---

### Task 2.2: Timeline evaluation (Node-safe)

**Files:** Create `packages/engine/src/anim/timeline.ts`, `packages/engine/test/timeline.test.ts`

**Interfaces:**
- Consumes: `Track`, `Keyframe`, `Ease`, `SceneFile['timeline']` (Task 2.1 — if the file is not there yet, declare the identical types locally in `timeline.ts` and say so; the controller swaps them to imports at integration).
- Produces:
  ```ts
  export function ease(kind: Ease, x: number): number            // x in [0,1]; ease-in = x², ease-out = 1-(1-x)², ease-in-out = smoothstep, step = 0 until x reaches 1
  export function wrapTime(t: number, duration: number, loop: boolean): number
  export function sampleTrack(track: Track, t: number): number | Vec3 | undefined
  export function evaluateTimeline(timeline: SceneFile['timeline'], t: number): Map<string, number | Vec3>
  export function frameCount(duration: number, fps: number): number   // Math.round(duration * fps), at least 1
  export function frameTime(index: number, fps: number): number        // index / fps
  export function upsertKey(track: Track, key: Keyframe, epsilon?: number /* 1e-4 */): Track   // replaces a key at the same t (within epsilon), keeps keys sorted
  export function removeKey(track: Track, t: number, epsilon?: number): Track
  ```
- Rules: keys are sorted by `t` before sampling; the segment's ease is the **left** key's `ease`; vectors interpolate per component; rotation interpolates per component in degrees (no shortest-path wrap in Phase 2); an empty track samples `undefined`; `loop: false` clamps `t` to `[0, duration]`.

- [ ] Steps: failing tests for every rule and the Review Focus 2 cases (before first, after last, loop wrap at exactly `duration`, step hold, duplicate `t` → later key wins, unsorted input), `frameCount(4, 30) === 120`, `frameCount(0.1, 24) === 2`; implement; pass. Report.

---

### Task 2.3: Light rigs and environments

**Files:**
- Create: `packages/engine/src/lighting/presets.ts` (Node-safe data), `packages/engine/src/lighting/rig.ts` (stage), `packages/engine/src/lighting/environment.ts` (stage), tests `packages/engine/test/lighting.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // presets.ts (root)
  export interface LightDef { type: 'directional' | 'hemisphere' | 'ambient' | 'spot'; color: string; groundColor?: string; intensity: number; position?: Vec3; target?: Vec3; angle?: number; castShadow?: boolean }
  export const LIGHTING_PRESETS: Record<LightingPresetId, { label: string; lights: LightDef[] }>
  // rig.ts (stage)
  export function buildLightRig(preset: LightingPresetId, opts: { intensity: number; rotation: number /* degrees around Y */ }): Group   // name '__zee_lights'
  // environment.ts (stage)
  export interface EnvironmentHandle { texture: Texture | null; background: Texture | Color | null; dispose(): void }
  export async function buildEnvironment(renderer: WebGPURenderer, spec: SceneFile['environment'], resolveUrl: (ref: string) => string): Promise<EnvironmentHandle>
  ```
- Presets (positions in scene units, intensities for physically based lights in three 0.187 — tune by eye but keep these relationships): `studio` = key directional `#ffffff` 3.0 at `[3, 4, 2]` + fill directional `#dfe8ff` 1.0 at `[-4, 2, 1]` + rim directional `#ffffff` 2.0 at `[0, 3, -4]` + hemisphere `#ffffff`/`#444444` 0.4; `softbox` = hemisphere 1.2 + large-angle spot 2.0 from `[0, 5, 2]`; `rim` = two back directionals 3.0 at `[±3, 2, -3]` + ambient 0.15; `flat` = ambient 1.0 + hemisphere 0.8; `dramatic` = one spot 6.0 from `[2, 5, 1]` angle 25°, ambient 0.05; `outdoor` = sun directional `#fff2d6` 4.0 at `[5, 8, 3]` castShadow + hemisphere `#bcd8ff`/`#6b5a45` 0.8; `none` = no lights.
- Environments: `studio` → `new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), blur × 0.1).texture`; `sky` → a TSL gradient sphere scene (zenith `#5d8bd6`, horizon `#f2efe6`, ground `#5a5348` by `normalWorld.y`) through `fromScene`; `hdri` → `HDRLoader` (or `EXRLoader` for `.exr`) on `resolveUrl(spec.hdri)`, `EquirectangularReflectionMapping`, then `fromEquirectangular`; `none` → null. `background`: `environment` → the env texture (blurred via `scene.backgroundBlurriness = blur` by the caller), `color` → `new Color(spec.color)`, `transparent` → null. Intensity is applied by the caller via `scene.environmentIntensity`.

- [ ] Steps: failing Node tests for the data (every preset id present, labels, `none` empty, all colors valid, `buildLightRig('studio', { intensity: 2, rotation: 90 })` doubles intensities and rotates the group 90° — `buildLightRig` uses `three` core only so it runs in Node); implement; verify `buildEnvironment` in headless Chromium with a scratch page as Task 1.7 did (studio and sky produce a non-null texture, a mirror-like sphere shows variation) or report what could not be verified. Report.

---

### Task 2.4: Video presets and encoders

**Files:**
- Create: `packages/engine/src/render/videoPresets.ts` (root), `packages/engine/src/render/renderVideo.ts` (stage), `packages/engine/src/render/renderGif.ts` (stage), tests `packages/engine/test/video-presets.test.ts`, `packages/engine/test/renderVideo.test.ts`
- Modify: `packages/engine/src/render/renderImage.ts` (`RenderHooks.render?(): void` — when present it renders the frame instead of `renderer.render(scene, camera)`)

**Interfaces:**
- Produces:
  ```ts
  export type VideoContainer = 'mp4' | 'webm' | 'gif'
  export type VideoCodec = 'avc' | 'vp9'
  export interface VideoPreset { id: string; label: string; group: 'social' | 'screen' | 'master' | 'gif'; width: number; height: number; fps: 12 | 15 | 24 | 30 | 60; container: VideoContainer; codec: VideoCodec | null; bitrateMbps: number | null; maxColors?: number }
  export const VIDEO_PRESETS: readonly VideoPreset[]
  export function getVideoPreset(id: string): VideoPreset | undefined
  export function videoFileName(sceneId: string, presetId: string, container: VideoContainer): string
  export function videoMimeType(container: VideoContainer): string   // video/mp4 | video/webm | image/gif
  // stage
  export interface FrameSource extends RenderHooks { setTime(t: number): void }
  export interface VideoResult { blob: Blob; frames: number; width: number; height: number }
  export class CodecUnsupportedError extends Error { readonly codec: VideoCodec }   // message per Global Constraints
  export async function renderVideo(source: FrameSource, timeline: { duration: number }, preset: VideoPreset, opts?: { onProgress?(done: number, total: number): void; signal?: AbortSignal }): Promise<VideoResult>
  export async function renderGif(source: FrameSource, timeline: { duration: number }, preset: VideoPreset, opts?: same): Promise<VideoResult>
  ```
- `VIDEO_PRESETS` (id, label, group, size, fps, container, codec, Mbps): `reel` "Reel / Story" social 1080×1920 30 mp4 avc 12 · `square-video` "Square video" social 1080×1080 30 mp4 avc 10 · `x-video` "X video" social 1280×720 30 mp4 avc 8 · `hd-30` "HD 1080p30" screen 1920×1080 30 mp4 avc 16 · `hd-60` "HD 1080p60" screen 1920×1080 60 mp4 avc 24 · `uhd-30` "UHD 4K30" screen 3840×2160 30 mp4 avc 45 · `master-60` "Master 1080p60 (high bitrate)" master 1920×1080 60 mp4 avc 50 · `webm-hd` "WebM 1080p30" screen 1920×1080 30 webm vp9 12 · `gif-square` "GIF square" gif 600×600 15 gif null null maxColors 256 · `gif-wide` "GIF wide" gif 800×450 15 gif null null 256.
- Frame loop (both encoders): `frames = frameCount(duration, fps)`; pause the source; set aspect; for `i` in `0..frames-1`: `setTime(frameTime(i, fps))`, render at `width × height` backing (no supersampling for video), draw onto a `width × height` 2D canvas in the same task, hand the canvas to the encoder, report progress, check `signal.aborted` (throw `AbortError`); restore in `finally`. Video: mediabunny `Output` with `Mp4OutputFormat({ fastStart: 'in-memory' })` or `WebMOutputFormat()`, `BufferTarget`, `CanvasSource(canvas, { codec, bitrate: Mbps × 1e6 })`, `await source.add(i / fps, 1 / fps)`, `finalize()`; check `VideoEncoder.isConfigSupported` (or mediabunny's `canEncodeVideo`) first and throw `CodecUnsupportedError`. GIF: gifenc `GIFEncoder`, per frame `quantize(rgba, maxColors)` + `applyPalette`, `writeFrame(index, w, h, { palette, delay: 1000 / fps })`, `finish()`; first frame sets `repeat: 0` (loop forever).

- [ ] Steps: failing Node tests for the preset data (ten presets, unique ids, names, mime types) and for the frame scheduling with a fake `FrameSource` and a stub encoder injected through an optional `opts.encoder` seam (records `setTime` calls `[0, 1/30, …]` for 120 frames at 4 s/30 fps; abort after 3 frames throws and restores; unsupported codec stub → `CodecUnsupportedError` with the exact message); implement; verify in headless Chromium with a scratch page that `webm-hd` and `gif-square` produce playable files (WebM decodes in a `<video>`, GIF decodes with N frames) and report whether `avc` is supported there. Report REFERENCES rows for mediabunny and gifenc.

---

### Task 2.5: Post-processing pipeline

**Files:** Create `packages/engine/src/post/pipeline.ts` (stage), `packages/engine/test/post.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export class PostPipeline {
    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera)
    setEffects(effects: PostEffect[]): void      // rebuilds the node graph only when the effect kinds/order change; otherwise updates uniforms
    setCamera(camera: Camera): void
    get active(): boolean                         // effects.length > 0
    render(): void                                // PostProcessing.render() when active, else renderer.render(scene, camera)
    dispose(): void
  }
  ```
- Graph: `scenePass = pass(scene, camera)`; color = `scenePass.getTextureNode()`; apply in file order: bloom → `color.add(bloom(color, strength, radius, threshold))`; vignette → multiply by `1 − amount × smoothstep(1 − softness, 1, length(screenUV − 0.5) × 2)`; colorGrade → exposure `× 2^exposure`, contrast around 0.5, saturation via luminance mix; pixelate → sample `scenePass` at `floor(screenCoordinate / size) × size` (or `pixelationPass` from the addons if it fits; document); grain → `film(color, amount)` from `FilmNode`. Output through `PostProcessing.outputNode`; color space conversion stays enabled (`outputColorTransform` default).

- [ ] Steps: Node tests that `setEffects` builds without throwing for each kind and for all five together, that identical kinds update uniform values without rebuilding (spy on a private rebuild counter exposed for tests), and that `active` follows the list; implement; headless check with a scratch page (bloom brightens highlights, pixelate yields blocks) or report what was unverified. Report.

---

### Task 2.6: Stage scene mode

**Files:** Modify `packages/engine/src/stage/Stage.ts`; create `packages/engine/src/stage/sceneGraph.ts` (instance loading/diffing, Node-testable parts), `packages/engine/test/sceneGraph.test.ts`

**Interfaces:**
- Consumes: Tasks 2.1–2.5.
- Produces:
  ```ts
  export interface SceneReport { instances: Record<string, MaterialReport & { error: string | null }>; warnings: string[] }
  export type LoadObject = (path: string) => Promise<ObjectFile>     // path relative to the workspace root
  class Stage {
    setScene(file: SceneFile, scenePath: string, deps: { loadObject: LoadObject; objectBaseUrl(path: string): string }): Promise<SceneReport>   // full (re)build; reuses loaded instance meshes whose object file text is unchanged
    updateScene(file: SceneFile): void            // cheap path: transforms, lighting params, environment intensity/background, post params, camera fov/projection
    setTime(t: number): void                      // evaluates the timeline and applies animated values
    play(): void; pause(): void; get playing(): boolean; get time(): number
    select(instanceId: string | null): void; get selected(): string | null
    onPick(cb: (instanceId: string | null) => void): () => void              // click (≤ 4 px movement) raycast on instance meshes
    onGizmo(cb: (e: { instanceId: string; transform: Transform; phase: 'start' | 'change' | 'end' }) => void): () => void
    setGizmoMode(mode: 'translate' | 'rotate' | 'scale'): void
    renderFrame(): void                           // one frame including post; used by renderImage/renderVideo hooks
    renderVideo(preset: VideoPreset, opts?): Promise<VideoResult>   // dispatches to renderVideo or renderGif by container
    cameraFromView(): SceneFile['camera']         // current orbit camera as file values
  }
  ```
- Rules: instance object paths are resolved relative to the scene file (`posix.join(dirname(scenePath), instance.object)`), loaded through `deps.loadObject`; a failed load or parse gives that instance `error: 'Missing object: <path>'` or the schema message and a grey placeholder box (0.25 units) at its transform; instance `materials` override the object's materials; `visible: false` hides it. While `playing`, the render loop advances `time` by real elapsed seconds, wraps or stops per `loop`, and applies `setTime`; timeline tracks override file values only while evaluated (the file's static values are the rest pose at `t` outside tracks). The gizmo (TransformControls, attached to the selected instance's root) disables orbit while dragging. Object mode (`setObject`) keeps working unchanged; switching modes clears the other mode's content.
- Node-testable `sceneGraph.ts`: `resolveInstancePath(scenePath, rel)`, `diffInstances(prev, next)` → `{ added, removed, changed, transformOnly }`.

- [ ] Steps: failing tests for `sceneGraph.ts`; implement both files; app typecheck stays green (no app changes here); browser verification happens in Task 2.13 — report anything you could not verify. Report.

---

### Task 2.7: App scene tabs, inventory, selection and gizmo write-back

**Files:**
- Create: `packages/app/src/scene/SceneViewport.tsx`, `packages/app/src/scene/useSceneTab.ts`, `packages/app/src/scene/sections/index.ts`, stub section files `packages/app/src/scene/sections/{Lighting,Environment,Post,Camera,Instance}Section.tsx`, stub `packages/app/src/scene/TimelinePanel.tsx`, tests `packages/app/test/useSceneTab.test.tsx`
- Modify: `packages/app/src/App.tsx`, `components/Inventory.tsx`, `components/Viewport.tsx` (dispatch to SceneViewport for scene tabs), `state/tabs.ts` (tab kind), `workspace/client.ts` (`fetchScene`, `saveScene`)

**Interfaces:**
- Tabs carry `kind: 'object' | 'scene'`. Inventory shows two groups, **Scenes** and **Objects**, each with a `+` button: New scene (prompt for a name → `scenes/<kebab>.scene.json` from `defaultSceneFile`), and on object rows a secondary action **Add to scene** (enabled when a scene tab is active; adds an instance with id = object id, deduplicated with `-2`, `-3`). Scene saves go through the same history + `lastSaved` + disk-wins machinery as objects (`commitScene(path, next, label)`); the gizmo's `start`/`end` bracket one gesture.
- Section registry contract for Wave D (no other file may need editing by those tasks): `sections/index.ts` exports `sceneSections: { id: string; title: string; Component: React.FC<SceneSectionProps> }[]` in order Instance, Camera, Lighting, Environment, Post; `SceneSectionProps = { file: SceneFile; selected: string | null; report: SceneReport | null; stage: Stage | null; onChange(next: SceneFile): void; onCommit(next: SceneFile, label: string): void; onReload(): void; externalChange: number }`. `TimelinePanel` props: `{ file: SceneFile; stage: Stage | null; selected: string | null; onCommit(next: SceneFile, label: string): void }`. Stubs render `null` except `InstanceSection`, which this task implements (instance name, object path, transform via the existing `TransformSection`, visible switch, remove instance, `Missing object` error).
- Test ids: `inventory-scene-row` (`data-path`), `inventory-new-scene`, `inventory-add-to-scene`, `scene-viewport`, `gizmo-mode-<translate|rotate|scale>`, `instance-error`.

- [ ] Steps: failing hook tests (open scene → load; external change during gesture → reload instead of save; add/remove instance produce the right file); implement; app tests, typecheck, build; manual check with `pnpm dev`. Report.

---

### Task 2.8: CLI scene, video and GIF render

**Files:** Modify `packages/cli/src/commands/render.ts`, `packages/cli/src/index.ts`, `packages/cli/src/headless/browser.ts`, `packages/app/src/RenderView.tsx`; tests in `packages/cli/test/render.test.ts`

- Targets: object ids/paths as today, plus scene ids/paths (`scenes/intro.scene.json` or `intro`, objects win on id clashes; `--scene` forces scene lookup). Presets: image presets for objects and scenes; video presets only for scenes (`Video presets need a scene; "<id>" is an object` → exit 2). Output name `videoFileName` for videos. Options: `--time <seconds>` (image of a scene at a time, default 0), `--browser chromium|chrome` (default `chromium`; `chrome` launches `channel: 'chrome'`); when a `mp4`/`avc` render fails with the codec message under `chromium`, retry once with `chrome` if it is installed and print `Retrying with Google Chrome for H.264`. Large outputs: `RenderView` transfers the blob in base64 chunks of 4 MiB through `window.__zeeRenderChunks` to avoid one huge `evaluate` string.
- [ ] Steps: failing tests for target resolution of scenes, preset/target validation messages, `--time` parsing; implement; integration tests (skipped without `ZEE_CHROMIUM_PATH`): scene PNG 1080×1080 and `gif-square` GIF with `frameCount` frames (decode the GIF header and count image descriptors). Report.

---

### Task 2.9: `zee-scene` skill and example scenes

**Files:** Create `skills/zee-scene/SKILL.md`, `skills/zee-scene/references/scene-schema.md` (generated from the scene zod schema), `skills/zee-scene/references/lighting-and-video.md` (generated from `LIGHTING_PRESETS` and `VIDEO_PRESETS`); modify the doc generator jobs and the up-to-date test; create `examples/zee/scenes/showcase.scene.json` (toon torus, stripes sphere and csg bracket on a turntable: a 4 s looping `rotation` track on each instance, studio lighting, bloom + vignette) and `examples/zee/scenes/product-shot.scene.json` (sample cube, softbox, sky environment, camera dolly track); extend the examples test to parse scenes.

- [ ] Steps: as Task 1.9 (tests first, generator, skill under 150 lines with exact CLI texts from `packages/cli/src`, `pnpm docs:schema` twice, cli build, tests). Report.

---

### Task 2.10: Scene drawer sections

**Files:** Replace the stubs `packages/app/src/scene/sections/{Camera,Lighting,Environment,Post}Section.tsx`; tests `packages/app/test/SceneSections.test.tsx`. No other file.

- Camera: projection segmented, fov number (10–120), **Set from view** (`stage.cameraFromView()` → commit), **Reset view**. Lighting: preset bar from `LIGHTING_PRESETS` labels, intensity (0–10), rotation (−180–180°, scrub 1°/px). Environment: kind segmented (Studio, Sky, HDRI, None), HDRI path text field shown for `hdri`, intensity (0–10), background segmented (Environment, Color, Transparent), color field (reuse `ParamField` color variant), blur (0–1). Post: list of effects in order with per-effect fields (same ranges as Task 2.1), add menu (Bloom, Vignette, Color grade, Pixelate, Grain), remove, move up/down. All edits: live `stage.updateScene(next)`, one commit per gesture with labels `Camera`, `Lighting`, `Environment`, `Post`. Test ids: `scene-camera-from-view`, `scene-lighting-preset-<id>`, `scene-env-kind-<kind>`, `scene-post-add`, `scene-post-effect-<index>`.
- [ ] Steps: failing component tests with a fake stage; implement; app tests, typecheck. Report.

---

### Task 2.11: Timeline panel and keyframes

**Files:** Replace the stub `packages/app/src/scene/TimelinePanel.tsx`; create `packages/app/src/scene/timeline/*` as needed; tests `packages/app/test/TimelinePanel.test.tsx`. No other file.

- Bottom panel (160 px, collapsible) visible on scene tabs: play/pause (`Space` when focus is not in an input), go to start, time readout `0.00 / 4.00 s`, frame readout at the scene fps, a ruler with seconds and frame ticks, a scrubber (drag seeks `stage.setTime` live), duration/fps/loop controls (commit label `Timeline`), one row per track (grouped by instance) with diamond markers at key times; selecting a marker and pressing Delete removes it; **Key** buttons for the selected instance (`Key position`, `Key rotation`, `Key scale`) and for the camera (`Key camera`) record the current value at the playhead with `upsertKey` (ease `ease-in-out`); a key's ease is editable from a small popover on the marker. Test ids: `timeline-play`, `timeline-time`, `timeline-scrubber`, `timeline-key-position`, `timeline-key-rotation`, `timeline-key-scale`, `timeline-key-camera`, `timeline-marker` (`data-target`, `data-t`).
- [ ] Steps: failing component tests with a fake stage (play toggles, scrub calls `setTime`, Key position commits a track with one key at the playhead, Delete removes it, duration change clamps keys out of range with a warning); implement; app tests, typecheck. Report.

---

### Task 2.12: Render dialog video and GIF modes

**Files:** Modify `packages/app/src/components/RenderDialog.tsx`, its tests, and the App wiring that passes render functions to it (App.tsx, the dialog props only).

- For scene tabs the dialog gains a mode switch **Image / Video / GIF**: Video lists `VIDEO_PRESETS` with `mp4`/`webm` containers, GIF lists the gif presets; duration and fps come from the scene (read-only, with a link-like button "Edit in timeline" that closes the dialog); progress bar `Frame <i> of <n>`; Cancel aborts through `AbortController`; codec errors show the exact message and keep the dialog usable; result preview is a `<video controls loop>` or `<img>`; Download and Save to workspace as for images (`renders/<videoFileName>`). Object tabs keep image-only. Test ids: `render-mode-<image|video|gif>`, `render-progress`, `render-video-preview`.
- [ ] Steps: failing component tests with fake renderers (progress updates, abort, codec error message); implement; app tests, typecheck, build. Report.

---

### Task 2.13: Phase 2 e2e acceptance

**Files:** Create `packages/app/e2e/{scene,scene-errors,timeline,video,cli-scene-render,phase-2-acceptance}.spec.ts`; extend `e2e/helpers/workspace.ts`.

- `scene.spec.ts`: new scene from the inventory, add two objects, select one by clicking it in the viewport, drag the gizmo → scene file transform changes once; external edit during drag → disk wins (RF4).
- `scene-errors.spec.ts`: an instance pointing at a missing object shows `instance-error` with `Missing object:` and the other instance still renders (RF1).
- `timeline.spec.ts`: key position at 0 and at 2 s with different x, scrub to 1 s → screenshot differs from both ends; play for 0.5 s changes the image.
- `video.spec.ts`: export `gif-square` from the dialog → the saved GIF has `frameCount(duration, 15)` frames (RF3); `webm-hd` export → `<video>` duration within 1 frame of the scene duration; an `mp4` preset either succeeds or shows the exact codec message (RF5).
- `cli-scene-render.spec.ts`: `zee-tool render showcase --preset instagram-post` and `--preset gif-square` in a tmp copy of the example workspace.
- `phase-2-acceptance.spec.ts`: the phase gate — build a two-object looping scene in the UI, export GIF and WebM from the dialog, render a PNG of the scene from the CLI.
- [ ] Steps: as Task 1.12 (run twice with `ZEE_CHROMIUM_PATH`; app bugs reported precisely and marked `test.fixme`). Report.

---

## Verification (whole phase)

- `pnpm typecheck && pnpm test && pnpm build` green after each wave; `pnpm test:e2e` green after Task 2.13.
- Manual: `pnpm dev`, open `showcase`, play the timeline, export a GIF and a WebM, then `node packages/cli/bin/zee-tool.mjs render showcase --preset gif-square --workspace examples/zee`.
