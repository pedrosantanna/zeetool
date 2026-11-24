# Zee Tool Phase 3 — Rigs, Animation, Deformers and Procedural Characters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Objects can carry a humanoid rig, deformers and looping animations; a character generator builds rigged procedural humanoids from sliders; scenes play object animations in sync with their timeline; a Home view shows every asset as a thumbnail card.

**Architecture:** Merges master-plan Phases 3 and 4. Everything is procedural and CC0 by construction (no downloaded base meshes — the session's safety rules require explicit permission for downloads; CC0 packs such as Quaternius/MakeHuman can be added later behind the same humanoid bone map). Pure, Node-testable modules (bone map, mannequin generator, loop clips, deformers, retarget) use `three` core only and live under `@zee-tool/engine/rig`. The Stage gains an `AnimationMixer` driven deterministically by time.

**Tech Stack:** three 0.187 (`SkinnedMesh`, `Skeleton`, `Bone`, `AnimationClip`, `AnimationMixer`, `KeyframeTrack`s, `BufferGeometryUtils`), zod 4, React 19, Base UI, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-24-zee-tool-design.md` (sections 5, 9, 10). Master plan Phases 3–4.

## Global Constraints

- All earlier constraints apply (TSL only, Node-safe root, NodeNext `.js`, English, REFERENCES rows, controller owns `index.ts`/`package.json`/exports/REFERENCES, implementers never commit or install).
- Object files become `version: 3`; v1 and v2 migrate on read; writes are v3. Scene files stay `version: 1` (new optional instance field only).
- Humanoid bones use VRM 1.0 humanoid names (`hips`, `spine`, `chest`, `upperChest`, `neck`, `head`, `leftShoulder`, `leftUpperArm`, `leftLowerArm`, `leftHand`, the `right*` mirror, `leftUpperLeg`, `leftLowerLeg`, `leftFoot`, `leftToes`, the `right*` mirror). Y-up, meters, character faces +Z, feet on y = 0.
- Animation evaluation is deterministic: the Stage sets mixer time from scene/object time (`mixer.setTime`), never accumulates `delta` during export.
- New subpath `@zee-tool/engine/rig` (Node-safe, `three` core only).

## Review Focus

1. A v2 object file opens unchanged and saves as v3 with `rig: null`, `deformers: []`, `animations: []` preserved. → Task 3.1.
2. Generator parameters at their extremes (height 0/1, build 0/1, every style) produce a valid skinned mesh: every vertex's skin weights sum to 1 (±1e-4), no NaN positions, feet at y = 0 (±1 mm). → Task 3.3.
3. Loop clips are seamless: the pose at t = 0 equals the pose at t = duration (±1e-5) for every track. → Task 3.4.
4. A GLB humanoid with unrecognized bone names opens without crashing and reports `No humanoid bone map: <n> bones, none matched`; procedural loops are disabled for it. → Tasks 3.2, 3.7.
5. Exporting a scene video with an animated character produces the same frame for the same time on two runs. → Task 3.7 test; Task 3.10 e2e.

## Waves

| Wave | Tasks |
|---|---|
| A | 3.1 schema v3 · 3.2 humanoid bone map · 3.3 mannequin generator · 3.4 loop clips · 3.5 deformers |
| B | 3.6 retarget + rig loading · 3.7 Stage animation |
| C | 3.8 object rig/animation/deformer sections + character panel · 3.9 Home view · 3.11 skills + examples |
| D | 3.10 e2e acceptance |

---

### Task 3.1: Object schema v3 (rig, deformers, animations, character mesh source)

**Files:** Modify `packages/engine/src/schema/object.ts`, `schema/migrations.ts`, `test/schema-object.test.ts`; modify `schema/scene.ts` (optional instance `animation`) and its test; regenerate skill references (`pnpm docs:schema`) and template/example copies; update every test fixture that treats `version: 3` as invalid to `99`.

**Interfaces (append to object.ts; Node-safe):**
```ts
export const HUMANOID_BONES = [/* the VRM names from Global Constraints, in that order */] as const
export type HumanoidBone = (typeof HUMANOID_BONES)[number]
export type RigSpec =
  | { kind: 'procedural' }                                   // skeleton built by the character generator
  | { kind: 'glb'; humanoid: Partial<Record<HumanoidBone, string>> | 'auto' }   // bones from the GLB; 'auto' = detectHumanoid
export type DeformerSpec =
  | { kind: 'bend'; axis: 'x' | 'y' | 'z'; angle: number /* deg */; center: number; extent: number }
  | { kind: 'twist'; axis: 'x' | 'y' | 'z'; angle: number; extent: number }
  | { kind: 'taper'; axis: 'x' | 'y' | 'z'; amount: number /* -1..1 */; extent: number }
  | { kind: 'lattice'; resolution: [number, number, number]; offsets: Vec3[] /* length = product of resolution */ }
export const LOOP_IDS = ['idle', 'walk', 'run', 'jump', 'wave', 'dance'] as const
export type LoopId = (typeof LOOP_IDS)[number]
export interface AnimationSpec { id: string; source: { kind: 'loop'; loop: LoopId } | { kind: 'glb'; clip: string }; speed: number /* 0.1–4 */; loop: boolean }
export const CHARACTER_STYLES = ['stylized', 'realistic', 'videogame'] as const
export interface CharacterParams { height: number; build: number; genderPresentation: number /* -1..1 */; headScale: number; legLength: number; shoulderWidth: number }   // all 0..1 except genderPresentation
export type MeshSource = … | { kind: 'character'; style: (typeof CHARACTER_STYLES)[number]; params: CharacterParams; skin: string /* #rrggbb */; outfit: string /* #rrggbb */ }
// ObjectFile v3: rig: RigSpec | null; deformers: DeformerSpec[]; animations: AnimationSpec[]; activeAnimation: string | null
// scene.ts: SceneInstance gains optional animation?: { id: string; offset: number; speed: number } | null
```
Defaults: character params 0.5 each, genderPresentation 0, skin `#e8b996`, outfit `#3b5bdb`; `activeAnimation: null`. A `kind: 'character'` mesh implies `rig: { kind: 'procedural' }` — schema error `character meshes need rig.kind "procedural"` otherwise. Lattice `offsets.length` must equal the resolution product (each axis 2–6). `activeAnimation` must reference an `animations[].id`.

- [ ] Steps: failing tests (v2 → v3 migration lossless, RF1; each new variant parses; every rule above rejects with the stated message and path); implement; docs and copies; engine, cli, app tests green. Report the new exports.

---

### Task 3.2: Humanoid bone map (Node-safe)

**Files:** Create `packages/engine/src/rig/humanoid.ts`, `rig/index.ts` (subpath entry; controller adds the package export), `test/humanoid.test.ts`.

**Interfaces:**
```ts
export const HUMANOID_PARENT: Record<HumanoidBone, HumanoidBone | null>   // hips root; spine←hips; chest←spine; upperChest←chest; neck←upperChest; head←neck; shoulders←upperChest; upperArm←shoulder; lowerArm←upperArm; hand←lowerArm; upperLeg←hips; lowerLeg←upperLeg; foot←lowerLeg; toes←foot
export function detectHumanoid(boneNames: string[]): { map: Partial<Record<HumanoidBone, string>>; matched: number; problems: string[] }
export function requiredBonesMissing(map: Partial<Record<HumanoidBone, string>>): HumanoidBone[]   // required: hips, spine, head, both upper/lower arms, hands, upper/lower legs, feet
```
Detection normalizes names (lowercase, strip `mixamorig`, `:`, `_`, `.`, spaces, `def-`, `j_bip_c_`/`j_bip_l_`/`j_bip_r_` VRoid prefixes) and recognizes Mixamo (`LeftUpLeg`, `LeftLeg`, `LeftArm`, `LeftForeArm`, `Spine1/2`), Blender Rigify-like (`upper_arm.L`, `thigh.R`, `shin.L`), Quaternius/KayKit-like (`UpperArm.L`, `LowerLeg.R`), VRM names themselves, and side markers `L/R/left/right` as prefix or suffix. Zero matches → problem `No humanoid bone map: <n> bones, none matched` (RF4).

- [ ] Steps: failing tests with name lists for each convention (full maps), a partial rig (missing hands → `requiredBonesMissing` lists them), and a non-humanoid list (RF4 message); implement; pass. Report.

---

### Task 3.3: Procedural mannequin generator (Node-safe)

**Files:** Create `packages/engine/src/rig/mannequin.ts`, `test/mannequin.test.ts`.

**Interfaces:**
```ts
export interface MannequinResult { mesh: SkinnedMesh; skeleton: Skeleton; bones: Record<HumanoidBone, Bone>; height: number }
export function buildMannequin(style: CharacterStyle, params: CharacterParams, colors: { skin: string; outfit: string }): MannequinResult
```
- Proportions: total height `1.45 + 0.5 × height` m; head height = total / headsTall with headsTall `stylized 4.5`, `realistic 7.5`, `videogame 6` (and `headScale` scales the head ±25 %); leg length share `0.45 + 0.1 × legLength`; shoulder width `0.30 + 0.12 × shoulderWidth + 0.04 × genderPresentation(−)` …; hips width `0.26 + 0.08 × build + 0.04 × genderPresentation(+)`; limb radii scale with `build` (0.7–1.4×). `genderPresentation` is a continuous axis (−1 broader shoulders/narrower hips, +1 the reverse, chest/hip curvature), never a binary switch.
- Geometry: each body part is a capsule/rounded box (`CapsuleGeometry`, `SphereGeometry` for head/hands, tapered `CylinderGeometry` for torso segments) positioned in bind pose (T-pose, arms along ±X), merged with `mergeGeometries`; segments `stylized 16`, `realistic 24`, `videogame 6` (flat shading for videogame); skin vs outfit via two material groups (head, hands, forearms skin; torso, legs, feet outfit).
- Skinning: every vertex gets up to 4 influences from the bones whose segment it belongs to, with smooth blending at joints (distance-based falloff over 0.06 m around each joint), normalized to sum 1 (RF2). Feet bottom at y = 0.
- Bone hierarchy per `HUMANOID_PARENT`, names = VRM names, rest positions at the joints.

- [ ] Steps: failing tests (RF2 at all extremes and styles; bone names and parents; height within 1 cm of the formula; vertex count per style ordering videogame < stylized < realistic); implement; pass. Report.

---

### Task 3.4: Procedural loop clips (Node-safe)

**Files:** Create `packages/engine/src/rig/loops.ts`, `test/loops.test.ts`.

**Interfaces:**
```ts
export const LOOP_DURATIONS: Record<LoopId, number>   // idle 3, walk 1.1, run 0.7, jump 1.2, wave 2, dance 2
export function buildLoopClip(id: LoopId, opts?: { style?: CharacterStyle; stride?: number /* 0..1 */ }): AnimationClip   // tracks named `<vrmBone>.quaternion` and `hips.position`
```
- Keyframes at 30 Hz sampled from closed-form periodic functions (sin/cos of `2π t / duration`) so the first and last keys are identical (RF3). Walk: hips bob 2.5 cm at 2× frequency, legs ±28° at the hip, knee bend 0–45°, opposite arm swing ±20°, spine counter-twist 4°; run: larger amplitudes, forward lean 10°, elbows bent 80°; idle: breathing (chest 1.5°), weight shift (hips ±1 cm); jump: crouch → extend → air (hips +0.35 m) → land, arms up; wave: right arm raised, forearm oscillating ±25°; dance: hips sway and alternating arm pumps. Stylized style exaggerates amplitudes by 1.3×.
- Root motion is in place (no forward translation).

- [ ] Steps: failing tests (RF3 per loop and track; duration per loop; track names are valid VRM bones; walk hip angle peaks within ±1° of 28°); implement; pass. Report.

---

### Task 3.5: Deformers (Node-safe)

**Files:** Create `packages/engine/src/rig/deformers.ts`, `test/deformers.test.ts`.

**Interfaces:** `export function applyDeformers(geometry: BufferGeometry, specs: DeformerSpec[]): BufferGeometry` (returns a new geometry, recomputes normals; input untouched). Bend: rotate each vertex around the axis perpendicular plane by `angle × clamp((coord − center) / extent, 0, 1)` (Blender-like simple bend); twist: rotation about the axis proportional to coordinate within `extent`; taper: scale perpendicular coords by `1 + amount × t`; lattice: trilinear free-form deformation over the geometry bounding box with the offsets grid (identity offsets leave positions unchanged). Order = array order.

- [ ] Steps: failing tests (identity lattice unchanged within 1e-6; bend 90° over a 1 m Y-extent moves the tip of a 1 m box to x ≈ 2/π; twist 180° flips the top face; taper −1 collapses the top to the axis; input not mutated); implement; pass. Report.

---

### Task 3.6: Retarget and rig loading

**Files:** Create `packages/engine/src/rig/retarget.ts` (Node-safe), `packages/engine/src/stage/rigLoader.ts` (stage), tests `test/retarget.test.ts`.

**Interfaces:**
```ts
export function retargetClip(clip: AnimationClip, map: Partial<Record<HumanoidBone, string>>, opts?: { restPoseDelta?: Map<string, Quaternion> }): AnimationClip   // renames `<vrm>.quaternion` tracks to the target bone names; drops tracks without a target; applies rest-pose delta when given
export interface RigInstance { root: Object3D; skinned: SkinnedMesh[]; map: Partial<Record<HumanoidBone, string>>; clips: Map<string, AnimationClip>; problems: string[] }
export async function loadRig(object: ObjectFile, loaded: Object3D /* from loadMesh */, glbClips: AnimationClip[]): Promise<RigInstance>   // procedural: map = identity; glb: humanoid map or detectHumanoid; clips from animations[] (loops via buildLoopClip + retarget; glb clips by name)
```
`loadMesh` builds `kind: 'character'` via `buildMannequin` (and returns GLB animations on `userData.zeeClips`).

- [ ] Steps: failing tests (renaming to Mixamo names; tracks for missing bones dropped; procedural rig gets every loop clip; unknown GLB bones → RF4 problem and no loop clips); implement; pass. Report.

---

### Task 3.7: Stage animation and scene playback

**Files:** Modify `packages/engine/src/stage/Stage.ts`; tests for pure helpers.

**Interfaces:**
```ts
class Stage {
  // object mode
  setObject(…)                                 // also builds rig (Task 3.6), applies deformers to non-skinned meshes, plays activeAnimation in a loop
  playAnimation(id: string | null): void
  setAnimationTime(t: number): void            // deterministic pose for exports
  get animations(): { id: string; duration: number }[]
  // scene mode: instances with `animation` play that clip at (sceneTime − offset) × speed, wrapped by the clip duration when the object animation loops
}
export interface MaterialReport { …; problems?: string[] }   // rig problems surface here (RF4)
```
- Video export: `setTime` poses every mixer deterministically (RF5 test with a fake clock in Node: two evaluations at the same t yield identical bone quaternions).

- [ ] Steps: failing Node tests for the time mapping helper (`animationTime(sceneT, offset, speed, duration, loop)`); implement; engine and app tests; scratch-page browser check (character renders, walk loop pose differs between t = 0 and 0.25 s, scene GIF of a walking character has stable frames across two runs). Report.

---

### Task 3.8: Object rig/animation/deformer sections and the character panel

**Files:** Create `packages/app/src/components/{AnimationSection,DeformerSection,CharacterPanel}.tsx` and tests; modify `App.tsx` (sections for objects; New character in the inventory), `components/Inventory.tsx`, `scene/sections/InstanceSection.tsx` (instance animation picker).

- Animation section: list of `animations` with add (loop picker from `LOOP_IDS`, or GLB clip names), speed, loop switch, remove, play/stop (sets `activeAnimation`), scrub slider for the pose. Deformer section: add Bend/Twist/Taper/Lattice (lattice offsets edited as a small grid with per-point XYZ fields for resolution 2×2×2 only in Phase 3; larger resolutions show "edit in file"), per-deformer fields, reorder, remove. Character panel (shown for `mesh.kind === 'character'`): style segmented, sliders for each param (`genderPresentation` labeled "Masculine ↔ Feminine presentation"), skin and outfit colors, **Randomize** (seeded, writes params). New character: inline name → `objects/<id>.object.json` with defaults and `animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }]`, `activeAnimation: 'idle'`. Instance section gains an animation picker (object's animations), offset and speed. All commits go through history.
- [ ] Steps: failing component tests; implement; app tests, typecheck, build; manual browser check. Report.

---

### Task 3.9: Home view with thumbnails

**Files:** Create `packages/app/src/home/{HomeView,ThumbnailCache}.tsx|ts`, tests; modify `App.tsx` (a pinned **Home** tab, first in the strip, opened at start and with `Cmd/Ctrl+Shift+H`), `components/TabStrip.tsx` (pinned tab without close button).

- Grid of cards for scenes and objects (sections "Scenes", "Objects", "Characters"), search box, sort by name/modified; each card shows a 256×256 thumbnail, name, kind badge, error badge; click opens the tab; empty state with the `npx zee-tool init` hint. Thumbnails: rendered on demand by a single offscreen Stage (one at a time, queue), `renderImage` with a 256² transparent preset, stored as `zee/renders/.thumbs/<path-hash>.png` via `saveBinary` and reused while the file text hash matches (hash in the filename); regenerated on `object-changed`/`scene-changed`. The `.thumbs` folder is gitignored by the template's `renders/.gitignore`.
- [ ] Steps: failing tests (cache key changes with file text; queue renders one at a time; search filters); implement; app tests, typecheck, build; manual check. Report.

---

### Task 3.10: Phase 3 e2e acceptance

**Files:** `packages/app/e2e/{character,animation,deformers,home,phase-3-acceptance}.spec.ts`.

- New character from the inventory → renders; sliders change the silhouette; switch style; add a walk loop and play → two screenshots 0.2 s apart differ; scene with a walking character → GIF export stable across two runs (RF5); bend deformer on a box changes the image; Home shows thumbnails for the example workspace and opens tabs; a GLB with unknown bones reports the RF4 problem.
- [ ] Steps: as Task 2.13. Report.

---

### Task 3.11: Skills `zee-rig`, `zee-animate`, `zee-character` and examples

**Files:** `skills/zee-rig/…`, `skills/zee-animate/…`, `skills/zee-character/…` (generated references: humanoid bone list with parents, loop ids and durations, deformer schema, character params), `examples/zee/objects/{hero-stylized,runner-videogame,twisted-column}.object.json`, `examples/zee/scenes/walk-cycle.scene.json`; generator jobs, up-to-date tests, examples test, template/example copies.

- [ ] Steps: as Task 2.9. Report.
