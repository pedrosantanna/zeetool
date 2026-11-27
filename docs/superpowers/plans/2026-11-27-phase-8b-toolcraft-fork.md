# Zee Tool Phase 8B: The App as a Fork of the Toolcraft Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zee Tool's UI runs on a pruned fork of the Toolcraft runtime that we own and edit. The shell is Toolcraft's: a full-bleed 3D canvas with floating, edge-snapping panels (Library on the left, controls on the right, timeline and toolbar at the bottom) and a document tab strip. The controls panel is generated per document from its file by a pure bridge, edits go back to the file once per gesture through the existing commit path, and undo is the existing file-text history. The Library shows systems and the real folder tree. An asset that uses a shared look shows that look on the Visual tab, marks every overridden field, and offers "Reset to look" and "Apply overrides to look". A look file opens as a document of its own. A Rig section shows the bone tree, and the toolbar toggles the skeleton. Once the ported e2e suite passes, the new package replaces `packages/app` and the old app is deleted.

**Architecture:** Toolcraft is the view layer over files. A `ZeeSession` (per app) owns open documents, the file-text `History`, `lastSaved` echo detection and the "disk wins at gesture end" rule, ported from `packages/app/src/App.tsx`. A pure `documentToToolcraft(doc, catalog, context)` builds a Toolcraft product definition, the control values and a target-to-leaf map. `ToolcraftRoot` runs with `persistenceAuthority="external"`, a host `ToolcraftHistoryPort` over `History`, no runtime history and a host gesture signal added to the fork. The root is keyed by the document's schema key and remounts only when the control set changes (document switch, style switch, scene selection kind); panel offsets, section collapse and scroll survive the remount through a localStorage `PanelMemory`. Lists, galleries, graphs and trees (animations, deformers, materials, nodes, instances, bones, export jobs) are Zee custom controls built from a small control kit on Toolcraft's UI primitives; scalar leaves of a fixed shape are generated controls. One `Stage` per open tab renders full-bleed under the panels, only the active one runs. The headless `?render=` page stays a bare `RenderView` outside the shell. The Node-side workspace plugin, the workspace client, `History`, gestures, thumbnails, config loading, node graphs and `RenderView` are imported from `packages/app` during the transition and moved at the swap.

**Tech Stack:** Toolcraft runtime and UI from `@pixel-point/toolcraft` starter 0.0.26 (MIT, Pixel Point), React 19.3, Base UI, Tailwind 4, motion 11, three 0.187 (one copy, engine aliased to source), Vite 8, Vitest 5 (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-systems-design.md` (sections 2, 3, 5 and 6, Phase 8B). Spike: `docs/superpowers/spikes/2026-11-27-toolcraft-fork.md`. Phase 8A plan: `docs/superpowers/plans/2026-11-27-phase-8a-systems.md`. Original design: `docs/superpowers/specs/2026-11-24-zee-tool-design.md`.

## Global Constraints

- Every earlier constraint still applies: TSL node materials only, the engine root, `/mesh` and `/rig` Node-safe, English everywhere, no state only in memory, every save through the session's `commit` (the successor of `commitObject`/`commitScene`), history file-text based.
- **Package and names.** Build in `packages/app-toolcraft`, package name `@zee-tool/app-toolcraft`, `private: true`, until parity. Task 8B.16 deletes `packages/app` and moves the new package to `packages/app` with the name `@zee-tool/app`, so `@zee-tool/app/vite`, the CLI dependency, `eject`, `pack:check` and the docs keep their names. Entry files keep the current names (`index.html`, `src/main.tsx`, `src/App.tsx`, `src/RenderView.tsx` after the swap) so `eject.spec.ts` and the eject README stay valid.
- **Layout inside the package.** `src/toolcraft/runtime/**` and `src/toolcraft/ui/**` are vendored, forked source. Zee code lives only in `src/zee/**` plus `src/main.tsx` and `src/App.tsx`. `src/zee/bridge/**` and `src/zee/session/**` import no React DOM API and no `three/webgpu` (they are Node-testable).
- **The fork ledger.** `packages/app-toolcraft/FORK.md` is the living list of every deletion and every edit of vendored files. An edit gets an id `E<n>`, a row (file, change, reason, task) and a marker comment `// zee-fork: E<n> <one line>` (or `{/* zee-fork: E<n> */}` in JSX) at each edited place. `test/fork-ledger.test.ts` fails when a marker has no row or a row has no marker. No vendored file is edited without a row.
- **Reuse by import during the transition.** `packages/app-toolcraft` aliases `@zee-app/*` to `../app/src/*` (Vite, Vitest and `tsconfig.json` paths) and imports, never copies: `workspace/client.ts`, `state/history.ts`, `state/gesture.ts`, `keyboard.ts`, `extend/*`, `RenderView.tsx`, `home/ThumbnailCache.ts`, `home/thumbRender.ts`, `home/useThumbnails.ts`, `home/model.ts`, `nodes/*`, `components/viewportFraming.ts`, `components/stageView.ts`, `components/inspector/lookModel.ts`, `components/inspector/styleModel.ts`, `components/inspector/PresetPreview.tsx`, `scene/useSceneTab.ts`, `scene/timeline/model.ts`, `scene/timeline/usePlayback.ts`, and after 8A.5 `workspace/looks.ts`. Old React components may be imported only as a temporary bridge where a task says so; every such import is gone by the end of Wave D (`test/no-legacy-ui.test.ts`). Task 8B.16 moves the reused modules and removes the alias.
- **Small additive changes to `packages/app`** are allowed only where a task lists them (the PUT response, the stored-text return of the save helpers and entry groups in `History`, all in 8B.5; `ZEE_APP_ROOT` in the CLI in 8B.6). They must keep the old app's tests green, and they must rebase on 8A.5 when it touches the same file.
- **One three.** No `three` pin in `packages/app-toolcraft/package.json` beyond `"three": "0.187.0"` (the root override keeps one copy). Engine aliases exactly as `packages/app/vite.config.ts` does, plus `@zee-tool/engine/node` before `@zee-tool/engine` once 8A.4 lands. `test/one-three.test.ts` resolves `three`, `three/webgpu` and `three/addons/controls/OrbitControls.js` from the package and from `packages/engine` and expects the same real paths.
- **Prune where `tsc` allows.** Delete `runtime/model-import/`, `runtime/testing/`, the prose of `runtime/contracts/`, the layers and media modules, the runtime export pipeline (Zee keeps its deterministic renderers and CLI), `@tanstack/react-router` and the VGPU provider, plus everything the spike deleted. A module that `tsc` still needs after the cut stays and gets a "kept because" line in FORK.md.
- **Product rules.** No create or import UI: no New button, no file upload, no drop import (the runtime's drop handlers are not mounted). Composing existing things (add an object to a scene), editing, rendering and exporting stay. No hard-coded categories: the Library lists systems and the folder tree, with an icon per file type (object, scene, look, system). The legacy `CharacterPanel` is not ported; a character file opens with the generic sections.
- **Every component implements every state** (empty, loading, error, disabled, hover, focus, active, selected), tested in jsdom for the control kit and in e2e for the shell. Keyboard shortcuts match the current app (table in 8B.6).
- **The headless page.** `?render=` (and `&export=`) mounts `RenderView` alone: no `ToolcraftRoot`, no runtime CSS beyond the base reset, `window.__zeeRenderChunks` unchanged. `test/render-entry.test.ts` walks `RenderView`'s static import graph and fails on any path under `src/toolcraft/`.
- **Dependencies.** Shared files owned by the controller: every `package.json`, `pnpm-workspace.yaml`, root `tsconfig.json`, root `vitest.config.ts`, `docs/REFERENCES.md` rows for dependencies. Implementers do not commit and do not run `pnpm add` or `pnpm install`; they list the lines they need in their report. The controller runs `pnpm install` once, after 8B.1 creates the package. Commit messages are given per task for the controller.
- **Other agents** are moving the example content into `packages/app/e2e/fixtures/workspace` (8A.1) and editing engine Stage and rig files. 8B tasks read engine files and never edit them; anything the UI needs from the engine that 8A does not provide is reported, not added.
- **Phase 8A dependency.** Tasks marked **[8A]** need 8A.3 to 8A.5 landed (look files, `look.use`, the index fields `systems`, `looks`, `system`, `look`, the `look-changed` event, `SharedLooks`). Tasks without the mark must not read those fields or types; they compile against the current index (`objects`, `scenes`). `Stage.rigTree` and `Stage.setRigVisible` (8A.2) have landed (commit `2538d01`).

## Review Focus

1. **One write per gesture, none from a remount.** A slider drag makes 0 PUTs while moving and exactly 1 at its end; a typed number, a select, a switch and an arrow-key step each make exactly 1; Escape during a drag makes 0 and restores the start value; a remount after a style switch or a tab switch makes 0. → Task 8B.2 `gesture-signal.test.tsx` (`slider drag emits live then one end`, `escape emits cancel`); Task 8B.5 `session.test.ts` (`a remount commits nothing`, `a live run commits once at end`); Task 8B.15 `one PUT per gesture on every control kind`.
2. **Undo after repeated remounts** (the spike's flake) and across two files. Cmd+Z after five style switches reverts the last switch every time; a skipped entry always shows the "changed outside Zee Tool" notice, never fails silently; "Apply overrides to look" undoes both files in one step. → Task 8B.5 `undo-remount.test.ts` (`fifty runs of five style switches and one undo restore the previous text`), `history-port.test.ts` (`a skipped entry reports a notice`); Task 8B.13 `apply to look undoes as one entry`.
3. **Disk wins at gesture end, and echoes are not edits.** An agent write during a drag shows the disk values when the drag ends and keeps nothing of the drag; the watcher's echo of our own write is not treated as an outside edit; a server that canonicalizes differently from the browser (engine dist versus source) never makes the next undo skip. → Task 8B.5 `session.test.ts` (`disk wins over a live run`, `our echo does not reload`, `history uses the text the server stored`); Task 8B.14 ported `scene.spec.ts` (outside edit mid-drag).
4. **Look overrides are exactly the file.** The marker shows on a field iff the asset's ref holds that leaf; "Reset to look" removes only that leaf; "Apply overrides to look" writes the leaves into the existing look file, clears them from the asset, never creates a look file, and every other asset using the look updates; a look file edited on disk reloads every tab that uses it. → Task 8B.13 `overrides.test.ts` (`marks exactly the ref leaves`, `reset removes one leaf`, `apply writes the look and clears the asset`, `apply is disabled without a look file`); Task 8B.15 `apply overrides to look updates the other asset`.
5. **The CLI render contract.** `zee-tool render` and `export` still drive `?render=` with no Toolcraft code loaded, produce byte-identical PNGs for the fixture objects before and after the swap, and `zee-tool dev`, `eject` and `pack:check` work on the swapped package. → Task 8B.6 `render-entry.test.ts`; Task 8B.16 `cli-render.spec.ts`, `eject.spec.ts`, `pnpm pack:check`, and `render-parity.spec.ts` (`fixture renders are byte-identical to the pre-swap baseline`).

## Waves

| Wave | Tasks (parallel within a wave, disjoint files) | Needs |
|---|---|---|
| A | 8B.1 package, prune, ledger | — (controller runs `pnpm install` after it) |
| B | 8B.2 runtime fork edits · 8B.3 bridge · 8B.4 control kit · 8B.5 session and history | 8B.1 |
| C | 8B.6 shell, viewport, tabs, toolbar, shortcuts · 8B.7 Library | B |
| D | 8B.8 object Model tab · 8B.9 Visual tab · 8B.10 scene Model tab and timeline · 8B.11 Export tab, dialogs, Home · 8B.12 Rig section and skeleton toggle | C |
| E | 8B.13 **[8A]** looks and systems: look in use, overrides, look documents, system info, Library by system | D, Phase 8A through 8A.5 |
| F | 8B.14 e2e port (two halves, disjoint spec lists) · 8B.15 Phase 8B acceptance | E |
| G | 8B.16 swap: one app package, CLI, docs | F, and 8A.9 landed |

Wave B shares interfaces fixed in this plan (`ToolcraftControlEdit`, `ZeeSession`, `ToolcraftDocument`), so its tasks start together. 8B.6 mounts the Library through the `LibraryPanelProps` contract in 8B.7, so both run in Wave C.

---

## The fork ledger (`packages/app-toolcraft/FORK.md`)

8B.1 creates the file with this content and every later task appends to it.

- **Header:** upstream (`@pixel-point/toolcraft` starter 0.0.26, generated 2026-11-24 with `npx @pixel-point/toolcraft create`, integrity manifest v3), licence (MIT, `LICENSE.md` kept verbatim, Pixel Point attribution in `NOTICE.md`), and the rule "nothing comes from upstream any more; every edit is ours and is listed here".
- **Deleted:** one row per path. Start with the spike's list (scripts, e2e, docs, `AGENTS.md`, Playwright and cutover configs, `.toolcraft/`, VGPU provider and integration, renderer providers, the signed manifest, app-defaults validation and authoring, `src/app/`, the desktop gate, `zee-plugin/`) and add the 8B.1 prune.
- **Kept because:** modules `tsc` still needs after a cut, with the importer that holds them.
- **Edits:**

| Id | File | Change | Reason | Task |
|---|---|---|---|---|
| E1 | `runtime/react/timeline/timeline-keyframe-row.tsx` | `style={… as never}` | motion 11 `MotionStyle` versus csstype of `@types/react` 19.3 | 8B.1 |
| E2 | `runtime/react/timeline/timeline-panel.tsx` | same cast | same | 8B.1 |
| E3 | `runtime/react/app-shell/toolcraft-root.tsx` | optional `historyPort` prop used by the toolbar and shortcuts | host history | 8B.1 |
| E4 | `runtime/state/types.ts` | `"library"` panel id in `ToolcraftPanelId`, `ToolcraftPanelsState`, `ToolcraftInitialState.panels` | Library panel | 8B.1 |
| E5 | `runtime/state/create-template-state.ts` | default and merged state for `panels.library` | same | 8B.1 |
| E6 | `runtime/react/panel-host/panel-host-config.ts` | `library` entry (handle drag, left/right snap, `top-12 left-2.5`) | placement | 8B.1 |
| E7 | `runtime/react/app-shell/toolcraft-browser-zoom-boundary.tsx` | `[data-zee-stage]` exempt from the capture `stopPropagation` | trackpad pinch reaches OrbitControls | 8B.1 |
| E8 | `runtime/schema/panels-schema-normalization.ts` | drop an empty Setup section; Defaults section only with settings transfer | no empty "SETTINGS" header | 8B.1 |
| E9 | `runtime/schema/runtime-setup-section.ts` | `enabled: Boolean(controls) && mode !== false` | `settingsTransfer: false` was ignored | 8B.1 |
| E10 | live-group controls in `ui/components/controls/**` and `runtime/react/controls-panel/controls-panel.tsx`; `toolcraft-root.tsx` | gesture phases on `ControlChangeMeta` and an `onControlEdit` root prop | proper gesture end for the host | 8B.2 |
| E11 | `runtime/react/controls-panel/layout/use-controls-panel-scroll.ts`, `controls-panel.tsx`, `runtime/state/types.ts` | `scrollMemory` prop; section collapse in `ToolcraftInitialState` | keep scroll and collapse across remounts | 8B.2 |
| E12 | `runtime/schema/types.ts`, `control-schema-normalization.ts`, `controls-panel-control-group.tsx`, `controls-panel-section.tsx` | optional `status` and `fieldActions` on controls, `actions` on sections, `onFieldAction` and `onSectionAction` props | look override markers and resets | 8B.2 |
| E13 | `runtime/react/controls-panel/controls-panel.tsx` | `header` slot under the panel title | Model, Visual, Export tabs | 8B.2 |
| E14 | `runtime/react/app-shell/toolbar-panel.tsx` | `start` and `end` slots; export `ToolbarIconButton` | Zee toolbar items | 8B.2 |
| E15 | `toolcraft-root.tsx`, `runtime/state/toolcraft-external-store.ts` | with a `historyPort`, the store records no history patches and the root registers no undo shortcut unless `historyShortcuts` is true | no dormant runtime history; one shortcut owner | 8B.2 |

---

### Task 8B.1: Package, prune and ledger

**Files:**
- Create `packages/app-toolcraft/` from the spike at `/private/tmp/claude-501/-Users-pedrosantanna-Development-zee-tool/7dd5c3fd-a1d3-4fc2-b1a7-17f05d936bdd/scratchpad/toolcraft-fork/`: copy `src/toolcraft/runtime/**`, `src/toolcraft/ui/**`, `src/styles.css`, `src/app-bootstrap.tsx` (merged into `src/main.tsx`), `index.html`, `LICENSE.md`, and the nine edited runtime files as they are there. Do not copy `node_modules`, `dist`, `src/routes`, `src/router.tsx`, `src/zee/` (later tasks port it) or the lockfile. If the scratchpad is gone, regenerate the starter at 0.0.26 in a temp folder and re-apply the spike's deletions and E1 to E9 from the spike report; record which path was taken in FORK.md.
- Create `packages/app-toolcraft/package.json` (scripts `dev`, `build`, `typecheck` = `tsc -p tsconfig.json --noEmit`, `test` = `vitest run`, `test:e2e` = `playwright test`; the gained dependencies of the spike report minus `@tanstack/react-router`, `cross-spawn`, `fflate` and the runtime's `@gltf-transform/*`, `mediabunny` and `meshoptimizer` once the export pipeline and model import are pruned; `@zee-tool/engine` and `@zee-tool/app` as `workspace:*`), `vite.config.ts`, `vitest.config.ts` (project name `app-toolcraft`, jsdom per file as in `packages/app`), `tsconfig.json` (extends `../../tsconfig.base.json`, `paths` for `@/*`, `@zee-app/*` and the engine entries), `playwright.config.ts` (a copy of `packages/app`'s, `testDir: ./e2e`).
- Create `src/main.tsx` (`?render=` → `RenderView` imported from `@zee-app/RenderView`; otherwise `<App/>`), `src/App.tsx` (placeholder `ToolcraftRoot` with an empty controls schema, the toolbar and a "Zee Tool" label), `NOTICE.md` (rewritten: Zee Tool includes source from the Toolcraft starter by Pixel Point under MIT, see `LICENSE.md`; the Inter font under OFL-1.1; no VGPU, no Mediabunny copy), `FORK.md` (above).
- Create tests: `test/fork-ledger.test.ts`, `test/one-three.test.ts`, `test/render-entry.test.ts` (here with the placeholder `main.tsx`), `test/pruned.test.ts`.
- Delete inside the copy, in this order, running `tsc` after each: `runtime/model-import/`, `runtime/testing/`, `runtime/react/controls-panel/testing/`, the prose exports of `runtime/contracts/` (keep only types other modules import), `runtime/react/layers/` and the media modules (`state/media-*`, `canvas-default-media-layer.tsx`, `toolcraft-media-presentation.tsx`) where nothing kept imports them, `runtime/export/` and `react/controls-panel/actions/export-*` plus `react/model-rendering/model-export*.ts`, `runtime/source-assets/` and `react/source-assets/` if only import paths use them, and the canvas drop import (`use-canvas-drop-import.ts`, `canvas-upload-routing.ts`).
- Modify (controller): root `tsconfig.json` references `packages/app-toolcraft`; `docs/REFERENCES.md` rows for the starter (version 0.0.26, MIT, "forked runtime, see `packages/app-toolcraft/FORK.md`", verified) and each gained dependency with its licence (`@fontsource-variable/inter` OFL-1.1 noted as a font dependency, not an asset under `assets/`).

**Interfaces:**
- Produces the package skeleton, the `@zee-app/*` alias and the ledger format above. No runtime behaviour change beyond E1 to E9.

- [ ] **Step 1: Write tests.**
  - `fork-ledger.test.ts`: `every zee-fork marker has a FORK.md row` and `every edit row has a marker in its files` (grep `src/toolcraft/**` for `zee-fork: E\d+`, parse the Edits table); `deleted paths are gone` (every Deleted row's path does not exist).
  - `one-three.test.ts`: `three resolves to one real path from app-toolcraft and engine` for `three`, `three/webgpu`, `three/tsl` and `three/addons/controls/OrbitControls.js`.
  - `pruned.test.ts`: `no source imports a pruned module` (no import of `model-import`, `runtime/testing`, `@tanstack/react-router`, `vgpu`, `runtime/export`); `package.json has no router, fflate or cross-spawn`.
  - `render-entry.test.ts`: `RenderView import graph has no toolcraft path` (resolve static imports from `src/main.tsx`'s render branch with a small resolver over `ts.preProcessFile`, following `@zee-app/*` and `@/` aliases; external packages are leaves).
- [ ] **Step 2: Copy, prune, write the configs.** Typecheck with the repo's TypeScript (5.9). If the vendored source needs TypeScript 6, stop and report the errors instead of bumping it (controller decision). Fix `@base-ui/react` 1.9 type drift inside the fork as ledger edits.
- [ ] **Step 3: Run** `pnpm --filter @zee-tool/app-toolcraft typecheck && pnpm --filter @zee-tool/app-toolcraft test && pnpm --filter @zee-tool/app-toolcraft build` → PASS. Report the file count, the LOC of `src/toolcraft/**` (non-test TS/TSX) and the main chunk size, next to the spike's 880 files, 115,953 LOC and 2.41 MB.
- **Commit:** `feat(app-toolcraft): vendored Toolcraft runtime fork, pruned, with a fork ledger`

---

### Task 8B.2: Runtime fork edits E10 to E15

**Files:**
- Modify (vendored, each with ledger rows and markers): `src/toolcraft/ui/components/controls/control-types.ts`; the controls that open live history groups: `slider/slider-control.tsx`, `range-slider/range-slider-control.tsx`, `color/color-value-control.tsx`, `color/palette-control-controller.ts`, `vector/vector-pad-field.tsx`, `text-input/text-input-control.tsx`, `code-textarea/code-textarea-control.tsx`, `curves/curves-control.tsx`, `gradient/gradient-stops-controller.ts`, `font-picker/font-picker-control.tsx` (each only if it survived the prune); `src/toolcraft/runtime/react/controls-panel/controls-panel.tsx`, `layout/use-controls-panel-scroll.ts`, `layout/controls-panel-control-group.tsx`, `layout/controls-panel-section.tsx`; `src/toolcraft/runtime/react/app-shell/toolcraft-root.tsx`, `toolbar-panel.tsx`; `src/toolcraft/runtime/state/toolcraft-external-store.ts`, `state/types.ts`; `src/toolcraft/runtime/schema/types.ts`, `schema/control-schema-normalization.ts`.
- Create: `packages/app-toolcraft/test/runtime/gesture-signal.test.tsx`, `test/runtime/panel-memory-props.test.tsx`, `test/runtime/field-status.test.tsx`, `test/runtime/slots.test.tsx`, `test/runtime/no-runtime-history.test.tsx` (all jsdom).

**Interfaces:**
- Produces:
  ```ts
  // ui/components/controls/control-types.ts (E10)
  export type ControlChangePhase = 'live' | 'end' | 'cancel'
  export type ControlChangeMeta = { history?: ControlChangeHistoryMode; historyGroup?: string; phase?: ControlChangePhase }
  // Every control that opens a live group sends phase 'live' with each merge change and, when the group
  // finishes (pointer up, Enter, blur, key up after arrow steps), one more onValueChange(current, { phase: 'end', historyGroup }).
  // Escape or pointercancel sends { phase: 'cancel', historyGroup } with the value at the group's start.

  // runtime/react/app-shell/toolcraft-root.tsx (E10, E15)
  export interface ToolcraftControlEdit {
    target: string
    value: unknown
    /** 'live' inside a gesture, 'end' or 'cancel' closing it, 'discrete' for a change outside any gesture. */
    phase: 'live' | 'end' | 'cancel' | 'discrete'
    group: string | null
  }
  // new ToolcraftRoot props
  onControlEdit?: (edit: ToolcraftControlEdit) => void
  historyShortcuts?: boolean        // default true without historyPort, false with one

  // runtime/react/controls-panel/controls-panel.tsx (E11, E12, E13)
  export interface ToolcraftScrollMemory { initialTop: number; onScroll(top: number): void }
  // new ControlsPanel props
  scrollMemory?: ToolcraftScrollMemory
  header?: React.ReactNode
  onFieldAction?: (target: string, actionId: string) => void
  onSectionAction?: (sectionId: string, actionId: string) => void
  // runtime/state/types.ts (E11): ToolcraftInitialState.panels.controls gains sectionsCollapsed?: Record<string, boolean>
  // runtime/schema/types.ts (E12): built-in and custom control schemas gain
  status?: { tone: 'override'; label: string }            // a dot before the label, label as its accessible name and tooltip
  fieldActions?: readonly { id: string; label: string }[] // in the label row's overflow menu and the control's context menu
  // section schemas gain
  actions?: readonly { id: string; label: string }[]      // buttons in the section header
  // runtime/react/app-shell/toolbar-panel.tsx (E14)
  start?: React.ReactNode; end?: React.ReactNode
  export function ToolbarIconButton(props: ToolbarIconButtonProps): React.JSX.Element
  ```
- Behaviour: `ControlsPanel` maps `meta.phase` to `ToolcraftControlEdit.phase`; a change without a phase and without `history: 'merge'` is `'discrete'`. With a `historyPort`, `createToolcraftExternalStore` gets `recordHistory: false` and the reducer commits no history patches (E15); the runtime keydown handler is registered only when `historyShortcuts` is true. Custom controls receive the same `setValue(value, meta)` and report phases the same way.

- [ ] **Step 1: Write failing tests.**
  - `gesture-signal.test.tsx`: `slider drag emits live then one end` (pointer down, three moves, up on a generated slider: `onControlEdit` phases `['live','live','live','end']`, last value equals the final one); `arrow keys emit live and end on key up`; `typed number emits one discrete`; `select and switch emit one discrete each`; `escape emits cancel with the start value`; `custom control phases pass through`.
  - `panel-memory-props.test.tsx`: `sectionsCollapsed in initialState collapses those sections`; `scrollMemory restores scrollTop on mount and reports scroll`.
  - `field-status.test.tsx`: `a control with status shows a marker with its label`; `a field action calls onFieldAction with target and id`; `section actions render in the header and call onSectionAction`; `defineToolcraft accepts status, fieldActions and section actions`.
  - `slots.test.tsx`: `ControlsPanel renders header under the title`; `ToolbarPanel renders start and end slots`.
  - `no-runtime-history.test.tsx`: `with a historyPort the store keeps no history patches after ten edits`; `with a historyPort Cmd+Z does not reach the runtime handler`; `without a historyPort the starter behaviour is unchanged`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- runtime` → FAIL.
- [ ] **Step 3: Implement** E10 to E15 with ledger rows and markers.
- [ ] **Step 4: Run** `pnpm --filter @zee-tool/app-toolcraft typecheck && pnpm --filter @zee-tool/app-toolcraft test` → PASS.
- **Commit:** `feat(app-toolcraft): gesture phases, panel memory, field status and slots in the forked runtime`

---

### Task 8B.3: The document bridge

**Files:**
- Create: `packages/app-toolcraft/src/zee/bridge/types.ts`, `targets.ts`, `objectDocument.ts`, `sceneDocument.ts`, `lookControls.ts`, `index.ts`. Port the logic of the spike's `src/zee/bridge.ts`.
- Create: `test/bridge/targets.test.ts`, `test/bridge/object.test.ts`, `test/bridge/scene.test.ts`, `test/bridge/define-cost.test.ts`.

**Interfaces:**
- Consumes: `ObjectFile`, `SceneFile`, `Look`, `StyleDef`, `StyleParamDef`, `STYLE_CATALOG`, `STYLE_IDS`, `resolveLookStyle`, `compactLook`, `styleParamId` (engine root); `defineToolcraft`, `defineToolcraftCustomControlType`, `ToolcraftProductDefinition` (runtime).
- Produces:
  ```ts
  export type ZeeDocument =
    | { kind: 'object'; path: string; file: ObjectFile }
    | { kind: 'scene'; path: string; file: SceneFile }
  // 8B.13 adds: | { kind: 'look'; path: string; file: LookFile }
  export type InspectorTab = 'model' | 'visual' | 'export'
  export type StyleCatalog = Readonly<Record<StyleId, StyleDef>>
  export interface BridgeContext {
    /** Scene tabs: the selected instance id (changes which controls exist). */
    selection: string | null
    /** 8B.13: the shared look a ref uses; null when none or unknown. */
    shared?: Look | null
  }
  /** A path into the file: ['transform','position'], ['look','params','light:key.azimuth'], ['look','outline','width'], ['camera','fov']. */
  export type LeafPath = readonly (string | number)[]
  export interface ToolcraftDocument {
    definition: ToolcraftProductDefinition
    values: Record<string, unknown>          // keyed by target
    leaves: Record<string, LeafPath>         // target -> leaf in the file
    sectionTab: Record<string, InspectorTab> // section id -> tab
    /** Same key = same control set; the host remounts the root on a new key. */
    schemaKey: string
  }
  export const ZEE_CONTROL = {
    vec3: defineToolcraftCustomControlType('zeeVec3'),
    section: defineToolcraftCustomControlType('zeeSection'), // a whole custom section body, by `component` id
  } as const
  export function encodeTarget(leaf: LeafPath): string     // [a-z0-9._-] only, reversible
  export function decodeTarget(target: string): LeafPath
  export function documentToToolcraft(doc: ZeeDocument, catalog: StyleCatalog, context: BridgeContext): ToolcraftDocument
  /** Folds edited values (a subset of targets) into the file. Untouched targets keep the file's text exactly.
   *  A style change starts from the new style's defaults (params dropped). The look is written through compactLook. */
  export function applyToolcraftEdit<D extends ZeeDocument>(doc: D, td: ToolcraftDocument, edits: Record<string, unknown>): D['file']
  ```
- Section ids and tabs. Object: `object-info`, `transform`, `motion`, `animations`, `deformers`, `rig` (model); `look`, `look.<group>` per style param group, `explode`, `material` (visual); `export-image`, `export-video`, `export-model` (export). Scene: `instance`, `scene-info`, `camera` (model); `look`, `look.<group>`, `explode`, `scene-light`, `scene-background`, `instance-material`, `lighting`, `environment`, `post` (visual); the three export sections. Custom sections use `{ type: ZEE_CONTROL.section, component: '<section id>' }` with no value target of their own; their bodies read the session (8B.8 to 8B.12).
- The schema key is `kind|path|style|selectionKind|materialMode` (selection kind = none, object instance; material mode = style, preset, module, graph). Lists (animations, deformers, instances, materials, bones) never enter the key.

- [ ] **Step 1: Write failing tests** (fixture files from `packages/app/e2e/fixtures/workspace` and `packages/engine/test/fixtures/models`; until 8A.1 lands use `examples/zee`).
  - `targets.test.ts`: `round-trips every leaf of every fixture`; `encodes the colon and camel case of param ids`; `rejects a target outside the alphabet`.
  - `object.test.ts`: `defineToolcraft accepts every fixture object`; `defineToolcraft accepts every style` (all `STYLE_IDS`); `applyToolcraftEdit with no edits returns the file unchanged`; `one slider edit changes one param leaf`; `a style edit drops params and keeps transform`; `the schema key ignores animations and deformers`; `sections carry their tab`.
  - `scene.test.ts`: `defineToolcraft accepts every fixture scene with and without a selection`; `a camera fov edit changes only camera.fov`; `the schema key changes with the selection kind only`.
  - `define-cost.test.ts`: `documentToToolcraft plus defineToolcraft stays under 15 ms per style` (median of 5 runs per style, Node).
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- bridge` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): pure document bridge for objects and scenes`

---

### Task 8B.4: Zee control kit

**Files:**
- Create: `packages/app-toolcraft/src/zee/controls/FieldRow.tsx`, `Vec3Control.tsx`, `SectionState.tsx`, `ListControl.tsx`, `TreeControl.tsx`, `ActionRow.tsx`, `ReadonlyTable.tsx`, `index.ts`. Build on `src/toolcraft/ui/components/**` (`Input`, `Button`, `Tooltip`, `Select`, `Separator`, `ScrollFade`, `PrimitiveArrowIcon`, `Spinner`, `Empty`) and the runtime's control-group label metrics so custom rows align with generated ones. Port `Vec3Control` from the spike.
- Create: `test/controls/*.test.tsx` (jsdom), one file per component.

**Interfaces:**
- Produces:
  ```tsx
  /** The label row custom controls do not get from the runtime: label, optional status dot and field actions, value slot. */
  export function FieldRow(p: { label: string; htmlFor?: string; status?: { tone: 'override'; label: string };
    actions?: readonly { id: string; label: string }[]; onAction?(id: string): void; disabled?: boolean; children: ReactNode }): JSX.Element
  /** Three-axis number control: type, Enter or blur commits; dragging an axis letter scrubs (phase live, end at pointer up);
   *  arrow keys step by `step` (Shift ×10); Escape cancels to the start value. data-testid `${testId}-x|y|z` and `${testId}-x-scrub`. */
  export function Vec3Field(p: { label: string; value: readonly [number, number, number]; step?: number; precision?: number;
    disabled?: boolean; testId: string; onEdit(v: [number, number, number], phase: 'live' | 'end' | 'cancel' | 'discrete'): void }): JSX.Element
  export const Vec3Control: ToolcraftCustomControlRenderer   // Vec3Field bound to setValue(value, { phase })
  export function SectionState(p: { state: 'empty' | 'loading' | 'error'; message: string; testId?: string }): JSX.Element
  /** Selectable rows with roving focus (Up, Down, Home, End, Enter, Space), optional trailing actions and an error tone. */
  export function ListControl<T>(p: { items: readonly T[]; key(item: T): string; label(item: T): string;
    selected?: string | null; onSelect?(key: string): void; trailing?(item: T): ReactNode; error?(item: T): string | null;
    empty: string; testId: string; rowTestId?: string }): JSX.Element
  /** A tree with expand state (Left, Right, Up, Down, Home, End, Enter), icons, selection and per-row tone. */
  export interface TreeNode { id: string; label: string; icon?: ReactNode; children?: TreeNode[]; tone?: 'default' | 'muted' | 'error' | 'accent'; title?: string; data?: Record<string, string> }
  export function TreeControl(p: { nodes: readonly TreeNode[]; expanded: ReadonlySet<string>; onExpandedChange(next: Set<string>): void;
    selected?: string | null; onSelect?(id: string): void; onActivate?(id: string): void; trailing?(node: TreeNode): ReactNode;
    empty: string; testId: string; rowTestId?: string }): JSX.Element
  export function ActionRow(p: { actions: readonly { id: string; label: string; icon?: ReactNode; disabled?: boolean; busy?: boolean; testId?: string; tone?: 'default' | 'primary' | 'danger' }[]; onAction(id: string): void }): JSX.Element
  export function ReadonlyTable(p: { rows: readonly { label: string; value: ReactNode; mono?: boolean }[]; testId?: string }): JSX.Element
  ```

- [ ] **Step 1: Write failing tests.** For each component: `renders the empty state`, `renders loading` and `error` where it has them, `disabled blocks input and focus`, `hover and focus styles apply` (data attributes `data-hover`/`data-focus-visible` set by the primitives), `selected row has aria-selected`, and its keyboard map. Plus `Vec3Field`: `typing then Enter emits one discrete`, `scrub emits live then end`, `escape restores the start value`, `rejects a non-number and restores the text`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- controls` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): Zee control kit on Toolcraft primitives`

---

### Task 8B.5: Session, history port and gesture coordinator

**Files:**
- Create: `packages/app-toolcraft/src/zee/session/documents.ts` (open documents, generalized from `packages/app/src/state/tabs.ts` with a `kind` union that 8B.13 extends), `session.ts`, `historyPort.ts`, `gestures.ts`, `panelMemory.ts`, `SessionProvider.tsx`, `index.ts`.
- Modify (`packages/app`, additive, rebase on 8A.5): `src/vite/workspacePlugin.ts`, a successful PUT of a JSON document answers `200` with `{ "text": <stored text> }` (binary PUTs unchanged); `src/workspace/client.ts`, `saveText`, `saveObject` and `saveScene` return the stored text (`Promise<string>`), falling back to the sent text when the body is empty; `src/state/history.ts`, `push` accepts `HistoryEntry | HistoryEntry[]` (a group applies only when every file matches, else the whole group is skipped and reported with its first changed path) and `HistoryResult.entry` becomes `entries: HistoryEntry[]` with `entry` kept as `entries[0]` for the old app.
- Modify tests in `packages/app`: `test/workspacePlugin.test.ts` (`PUT answers the stored text`), `test/history.test.ts` (`a group undoes both files`, `a group is skipped when one file changed`).
- Create: `test/session/session.test.ts`, `test/session/undo-remount.test.ts`, `test/session/history-port.test.ts`, `test/session/panel-memory.test.ts`.

**Interfaces:**
- Consumes: `History`, `HistoryEntry`, `HistoryResult` (`@zee-app/state/history`), `fetchObject`, `fetchScene`, `fetchText`, `saveObject`, `saveScene`, `saveText`, `subscribe`, `NotFoundError` (`@zee-app/workspace/client`), `ToolcraftHistoryPort`, `ToolcraftControlEdit` (runtime), `ZeeDocument` (bridge).
- Produces:
  ```ts
  export type DocumentState<F> = { status: 'loading' } | { status: 'ready'; file: F; text: string } | { status: 'error'; kind: 'schema' | 'not-found' | 'other'; message: string }
  export interface OpenDocument { path: string; kind: ZeeDocument['kind']; state: DocumentState<ZeeDocument['file']>; projection: 'perspective' | 'orthographic' }
  export interface SessionSnapshot {
    documents: readonly OpenDocument[]; activePath: string | null   // HOME_PATH = '__home__' is the pinned Home document
    index: WorkspaceIndex | null; connection: 'loading' | 'connected' | 'disconnected'
    externalChange: Readonly<Record<string, number>>; saveErrors: Readonly<Record<string, string>>
    notice: string | null; workspaceEvents: number; objectEvents: number; modelEvents: number
  }
  export interface ZeeSession {
    getSnapshot(): SessionSnapshot; subscribe(cb: () => void): () => void
    open(path: string): void; activate(path: string): void; close(path: string): void
    /** Saves, records one history entry (before = the document's text, or `base`), remembers lastSaved, clears the save error. Synchronous push before the PUT. */
    commit(path: string, next: ZeeDocument['file'], label: string, base?: ZeeDocument['file']): void
    /** Several files as one undo step (8B.13 apply-to-look). */
    commitGroup(changes: readonly { path: string; next: ZeeDocument['file'] }[], label: string): void
    /** Gesture end after externalChange moved: re-read; save `pending` on top only when disk equals lastSaved (our echo). */
    reload(path: string, pending: ZeeDocument['file'] | null, label: string): Promise<void>
    gestureStart(path: string): void; gestureEnd(path: string): void
    undo(): Promise<void>; redo(): Promise<void>
    readonly history: History
  }
  export function createZeeSession(deps?: Partial<SessionIO>): ZeeSession
  /** History as the runtime's port; a skipped result sets the session notice `Undo skipped: <name> changed outside Zee Tool`. */
  export function toolcraftHistoryPort(session: ZeeSession): ToolcraftHistoryPort
  /** Turns ToolcraftControlEdit phases into Stage-live updates and one commit per gesture. */
  export interface GestureCoordinator {
    onControlEdit(edit: ToolcraftControlEdit): void
    /** Called by the root's first effect after a mount; edits before it are dropped (no commit on remount). */
    armed(): void
  }
  export function createGestureCoordinator(opts: {
    session: ZeeSession; path: string; doc: ZeeDocument; td: ToolcraftDocument
    live(next: ZeeDocument['file']): void            // Stage only
  }): GestureCoordinator
  export interface PanelMemory {
    panels(): ToolcraftInitialState['panels']        // offsets, snapped edges, collapsed, hidden; one record for the app
    sections(path: string): Record<string, boolean>  // per document path, section id -> collapsed
    scroll(path: string, tab: InspectorTab): ToolcraftScrollMemory
    save(update: { panels?: ToolcraftPanelsState; path?: string; sections?: Record<string, boolean> }): void
  }
  export function createPanelMemory(storage?: Pick<Storage, 'getItem' | 'setItem'>): PanelMemory   // key 'zee.panels.v1', try/catch around storage
  ```
- **Undo flake, root cause.** Write the reproduction before any fix and record which of these the test proves: (a) the spike pushed history after `await saveText`, so an undo fired between the PUT and the push popped the previous entry; (b) the new root's first value emission after a remount produced a write when `applyToolcraftValues` canonicalized differently from the file, so the next undo found disk ≠ `after` and was skipped silently (the spike showed no notice); (c) `pointerDown` stayed true when the select popup unmounted under the pointer, so the style commit waited for a pointer up that never came. The fixes are binding whatever the proof shows: push synchronously before the PUT; `armed()` drops emissions before the root's first effect and any edit whose canonical text equals the document's text; gesture end comes only from E10 phases (no global pointer listeners); `history.after` is the text the server answered; a skipped step always sets the notice.

- [ ] **Step 1: Write failing tests** (fake IO with a controllable disk and watcher).
  - `session.test.ts`: `a live run commits once at end`; `a cancel commits nothing and restores the start`; `a discrete edit commits once`; `a remount commits nothing` (coordinator recreated with the same document, initial emission before `armed`); `disk wins over a live run` (watcher event during the run, disk differs: end reloads, no PUT); `our echo does not reload` (event whose text equals lastSaved); `history uses the text the server stored` (server canonical text differs from the client's: the next undo applies); `save error shows per path and clears on the next commit`; `object-removed closes the tab`.
  - `undo-remount.test.ts`: `fifty runs of five style switches and one undo restore the previous text` (randomized delays on PUT and watcher, seeded); `undo during a pending PUT applies to the right entry`.
  - `history-port.test.ts`: `snapshot follows canUndo and canRedo`; `a skipped entry reports a notice`; `a group undoes both files`.
  - `panel-memory.test.ts`: `round-trips panels, sections and scroll`; `bad JSON in storage falls back to defaults`; `storage that throws is ignored`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- session && pnpm --filter @zee-tool/app test -- workspacePlugin history` → FAIL, implement, → PASS. Report which flake cause the reproduction proved.
- **Commit:** `feat(app-toolcraft): file session, history port and gesture coordinator; PUT answers the stored text`

---

### Task 8B.6: Shell, viewport, tabs, toolbar and shortcuts

**Files:**
- Create: `packages/app-toolcraft/src/zee/shell/ZeeShell.tsx`, `DocumentRoot.tsx` (keyed `ToolcraftRoot` + `ControlsPanel` with the Model/Visual/Export header), `TabStrip.tsx`, `Toolbar.tsx`, `shortcuts.ts`, `Notices.tsx`, `ConfigBanner.tsx`; `src/zee/viewport/ViewportHost.tsx`, `StageTab.tsx` (ported from the spike's `ZeeViewport.tsx` and the behaviour of `packages/app/src/components/Viewport.tsx`), `FpsChip.tsx`, `AxisGizmo.tsx`, `Placeholder.tsx`; `src/zee/sections/registry.ts` (section id → custom component, filled by Wave D).
- Modify: `packages/app-toolcraft/src/App.tsx`, `src/main.tsx`.
- Modify (`packages/cli`): `src/commands/dev.ts`, `resolveAppRoot` honours `ZEE_APP_ROOT` (an absolute path with a `vite.config.ts`) before the ejected and packaged app, for e2e of the new package until the swap. Test in `packages/cli/test/dev.test.ts` → `ZEE_APP_ROOT overrides the packaged app`.
- Create: `test/shell/*.test.tsx` (jsdom with a fake session and a stub Stage factory), `e2e/helpers/ui.ts` (`openFromLibrary`, `showTab`, `expandSection`, `startDevToolcraft` = `startDev` with `ZEE_APP_ROOT` set to this package), `e2e/shell.spec.ts`.

**Interfaces:**
- Consumes: `ZeeSession`, `GestureCoordinator`, `PanelMemory` (8B.5); `documentToToolcraft`, `applyToolcraftEdit` (8B.3); E10 to E15 props (8B.2); `LibraryPanel` (8B.7, `LibraryPanelProps`); `Stage` (engine `/stage`); `isTypingTarget` (`@zee-app/keyboard`); `bannerMessages` (`@zee-app/extend/presets`); `CAMERA_PRESET_ORDER` (moved logic from the old Viewport; import the constant if exported, else re-declare it once in `viewport/presets.ts`).
- Produces:
  ```ts
  export interface StageRegistry { get(path: string): Stage | undefined; subscribe(cb: () => void): () => void }
  export interface SectionComponentProps { path: string; doc: ZeeDocument; session: ZeeSession; stage: Stage | null; selection: string | null }
  export const SECTION_COMPONENTS: Record<string, React.ComponentType<SectionComponentProps>>   // filled by Wave D
  export interface ShellCommands {                                    // read by Wave D and 8B.11/8B.12
    openRender(): void; openExport(): void; toggleRig(): void; setGizmoMode(m: 'translate' | 'rotate' | 'scale'): void
  }
  ```
- Behaviour to match: one `Stage` per open object or scene tab on its own canvas (`data-testid="viewport-canvas"`, host `data-testid="viewport"`, `data-zee-stage`), only the active one runs; an inactive Stage stops at once and is disposed after 30 s (re-created on activation); `viewport-placeholder` while a GLB is missing, `workspace-disconnected` without the API; `model-changed` rebuilds model-built tabs; shader modules re-import with the workspace event count; the FPS chip (`status-badge`, backend and fps) is always visible; the axis gizmo (`axis-gizmo`) and camera presets; Home is the pinned first tab (`tab-home`), tabs are `data-testid="tab"` with `data-active`, an error icon with the index error as tooltip, Cmd/Ctrl+W closes, Cmd/Ctrl+Shift+H goes Home; the inspector title (`inspector-title`) and kind subtitle in the controls panel header; Model/Visual/Export are `role="tab"` with names `Model`, `Visual`, `Export` and panels `inspector-panel-<tab>`; history notice (`history-notice`) and save errors (`save-error`); the config banner. The toolbar holds undo (`undo`) and redo (`redo`) with the next labels as tooltips, camera presets (`navigate-<id>`), frame (`view-frame`), reset (`view-reset`), projection (`projection-toggle` with `data-projection`), play (`viewport-play`), grid and quality (`view-menu`), theme (`theme-toggle`), Render (`render-open`) and Export (`export-open`); the skeleton toggle is added by 8B.12 and gizmo modes by 8B.10 through the `start`/`end` slots.

| Shortcut | Action | Old owner |
|---|---|---|
| Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z, Ctrl+Y | undo, redo (session) | `App.tsx` |
| Cmd/Ctrl+W | close tab | `TabStrip.tsx` |
| Cmd/Ctrl+Shift+H | Home | `App.tsx` |
| 1 to 7 | camera presets | `App.tsx` |
| O | projection | `App.tsx` |
| F | frame content | `CanvasControls.tsx` |
| ? | shortcut help | `CanvasControls.tsx` |
| G | grid | `layout.ts` |
| `[` and `]` | collapse Library, collapse controls | `layout.ts` |
| Cmd/Ctrl+. | hide all panels (show-interface button brings them back) | `layout.ts` |
| W, E, R, Escape, Delete | gizmo modes, deselect, remove instance (scene, 8B.10) | `useSceneTab.ts` |
| Shift+S | skeleton (8B.12) | new |

  Every shortcut is ignored in text inputs (`isTypingTarget`) and while a dialog is open. One document-level handler in `shortcuts.ts` owns them (the runtime registers none, E15).

- [ ] **Step 1: Write failing tests.**
  - `test/shell/document-root.test.tsx`: `remounts only on a new schema key` (an animations edit keeps the root, a style edit remounts); `restores section collapse and scroll after a remount`; `restores panel offsets after a remount`; `the header tabs filter sections without remounting`.
  - `test/shell/tabs.test.tsx`: `Home is pinned and first`, `Cmd+W closes the active tab`, `an errored tab shows the index error as tooltip`, `keyboard moves between tabs`.
  - `test/shell/shortcuts.test.ts`: one test per row of the table, plus `shortcuts are ignored in a text input` and `ignored while a dialog is open`.
  - `test/shell/viewport.test.tsx`: `only the active stage runs`, `an inactive stage is disposed after the timeout and recreated on activation`, `shows the placeholder for a missing GLB`.
  - `test/render-entry.test.ts` (from 8B.1) still passes with the real shell.
  - `e2e/shell.spec.ts`: `an object written to disk opens from the Library and renders full-bleed under the panels`; `orbit and wheel move the camera and write nothing`; `collapsing a panel never resizes the canvas` (canvas size before and after `[`); `remount p50 under 250 ms over six style switches` (probe `window.__zee.remounts`, report all values).
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- shell render-entry && pnpm --filter zee-tool test -- dev` → FAIL, implement, → PASS. Then `pnpm --filter @zee-tool/app-toolcraft test:e2e -- shell` → PASS.
- **Commit:** `feat(app-toolcraft): shell with full-bleed stages, document tabs, toolbar and shortcuts`

---

### Task 8B.7: Library panel

**Files:**
- Create: `packages/app-toolcraft/src/zee/library/LibraryPanel.tsx` (runtime floating panel id `library`, from the spike), `tree.ts` (pure), `icons.tsx`, `search.ts`.
- Create: `test/library/tree.test.ts`, `test/library/LibraryPanel.test.tsx`.

**Interfaces:**
- Consumes: `WorkspaceIndex` with `objects` and `scenes` only (no 8A fields here), `TreeControl` (8B.4), thumbnails `Thumbnails` (`@zee-app/home/useThumbnails`) for row thumbnails.
- Produces:
  ```ts
  export type LibraryFileKind = 'object' | 'scene' | 'look' | 'system'
  export interface LibraryLeaf { kind: LibraryFileKind; path: string; name: string; error: string | null }
  export interface LibraryFolder { id: string; name: string; path: string; folders: LibraryFolder[]; leaves: LibraryLeaf[] }
  /** The real folder tree of the index, folders first, both sorted by name; no fixed categories. */
  export function buildLibraryTree(index: Pick<WorkspaceIndex, 'objects' | 'scenes'>, extra?: readonly LibraryLeaf[]): LibraryFolder
  export function filterLibraryTree(root: LibraryFolder, query: string): LibraryFolder   // keeps ancestors of matches, case-insensitive on name and path
  export interface LibraryPanelProps {
    connection: 'loading' | 'connected' | 'disconnected'
    index: WorkspaceIndex | null
    activePath: string | null
    thumbs: ReadonlyMap<string, string>
    onOpen(path: string): void
    /** Present only while a scene tab is active: the row shows "Add <name> to scene". */
    onAddToScene?: (leaf: LibraryLeaf) => void
    /** 8B.13 passes the systems view; absent before 8A. */
    groups?: readonly { id: string; label: string; root: LibraryFolder }[]
  }
  ```
- Behaviour: rows keep `data-testid="inventory-row"` (objects, and looks after 8B.13) and `inventory-scene-row` (scenes) with `data-path`; an invalid file shows `inventory-error` with the parse error as tooltip; search `library-search`; empty, loading, disconnected and no-results states (`library-empty`, `library-loading`, `library-disconnected`, `library-no-results`); expand state per folder in `PanelMemory`; the active document's row is selected and revealed; the add-to-scene button (`inventory-add-to-scene`, accessible name `Add <name> to scene`) shows on hover and focus. No create, import, rename or delete actions.

- [ ] **Step 1: Write failing tests.**
  - `tree.test.ts`: `mirrors nested folders`, `sorts folders before files`, `keeps errored entries`, `filter keeps the ancestors of a match`, `no folder named after a mesh kind is invented` (a workspace with only `a.object.json` at the root gives one leaf at the root).
  - `LibraryPanel.test.tsx`: `opens a row on click and Enter`, `arrow keys move and expand`, `search filters`, `each state renders` (empty, loading, disconnected, no results), `add to scene appears only with onAddToScene`, `the active row is selected and scrolled into view`, `icon per kind`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- library` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): Library panel with the workspace folder tree`

---

### Task 8B.8: Object Model tab

**Files:**
- Create: `packages/app-toolcraft/src/zee/sections/object/InfoSection.tsx`, `MotionSection.tsx`, `AnimationsSection.tsx`, `DeformersSection.tsx`; register them in `sections/registry.ts` under `object-info`, `motion`, `animations`, `deformers`. Transform is generated (three `zeeVec3` controls, testids `transform-position-x` and so on, `transform-<key>-scrub`).
- Create: `test/sections/object-model.test.tsx`.

**Interfaces:**
- Consumes: `SectionComponentProps` (8B.6), `ListControl`, `FieldRow`, `SectionState`, `ReadonlyTable`, `ActionRow` (8B.4), `useGesture` (`@zee-app/state/gesture`), and the behaviour of `packages/app/src/components/inspector/ObjectTabs.tsx` (`ObjectInfoSection`), `MotionSection.tsx`, `components/AnimationSection.tsx`, `components/DeformerSection.tsx` (port the logic, rebuild the markup on the kit, keep their `data-testid`s).
- Behaviour: Info shows name, id, mesh source, parts and the Stage warnings (`object-warnings`, mesh, material and rig problems). Motion: entry presets (`motion-preset-<choice>`) and replay (`motion-replay`). Animations: the object's clips, the GLB clip list, add a loop from the engine's loop catalog, the active clip, pose scrub, with the same testids. Deformers: lattice and bend/twist lists with their params in degrees. A character file opens with these generic sections and no character panel.

- [ ] **Step 1: Write failing tests** in `object-model.test.tsx`: `info lists warnings`; `transform scrub commits once` (fake session counts commits); `motion preset commits once`; `adding a loop commits once and selects it`; `a deformer angle is stored in degrees`; `a character file shows the generic sections and no character controls`; empty states for no animations and no deformers.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- object-model` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): object Model tab on Toolcraft controls`

---

### Task 8B.9: Visual tab (objects and scenes)

**Files:**
- Create: `packages/app-toolcraft/src/zee/sections/visual/StyleSection.tsx` (section `look`: style picker cards with thumbnails, the style description, primary params, "Reset style"), `ExplodeSection.tsx`, `MaterialSection.tsx` (presets bar with `zee.config.ts` presets, shader module params, the node graph button and the node view mounted over the canvas), `SceneLightSection.tsx`, `SceneBackgroundSection.tsx`, `InstanceMaterialSection.tsx`, `LightingSection.tsx`, `EnvironmentSection.tsx`, `PostSection.tsx`; register them. Per-group style params stay generated by the bridge (`look.<group>` sections, with per-param and per-group reset as section actions through E12).
- Create: `test/sections/visual.test.tsx`.

**Interfaces:**
- Consumes: `StyleThumb` and `StyleThumbSource` (`@zee-app/components/inspector/PresetPreview`), `styleModel.ts` and `lookModel.ts` helpers (`@zee-app/...`), `NodeView` (`@zee-app/nodes/NodeView`, mounted in a portal host over the canvas that 8B.6 provides as `data-testid="node-view-host"`), `MaterialReport` from the Stage, config presets from the session.
- Behaviour: live Stage updates while a gesture runs (`stage.setLook`, `stage.applyMaterials` with the module version), one commit at the end; the style card list keeps `style-card-<id>`, `style-primary`, `style-reset-all` and `style-group-<group>`; a material under Visual › Material replaces the style's shading and says so; the instance material is disabled without a selection with the old note text.

- [ ] **Step 1: Write failing tests** in `visual.test.tsx`: `switching style commits once and remounts`; `a primary param drag commits once`; `group reset removes that group's params`; `explode amount commits once`; `a material preset commits once`; `a module param scrub commits once`; `node view opens over the canvas`; `scene light, background, environment and post each commit once`; `instance material is disabled without a selection`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- visual` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): Visual tab with styles, materials, nodes and scene look`

---

### Task 8B.10: Scene Model tab, gizmo and timeline

**Files:**
- Create: `packages/app-toolcraft/src/zee/sections/scene/InstanceSection.tsx`, `SceneInfoSection.tsx`, `CameraSection.tsx` (fov and projection generated; the camera position/target as `zeeVec3`); `src/zee/scene/SceneController.tsx` (wraps `useSceneTab` from `@zee-app/scene/useSceneTab` with the session's commit and reload), `src/zee/scene/TimelineDock.tsx` (the timeline in the runtime's `timeline` floating panel, bottom snap, shown only when the scene animates, with the old timeline's tracks, keys, ruler and playback rebuilt on the kit and Toolcraft primitives), `src/zee/scene/GizmoModes.tsx` (toolbar start slot: `gizmo-mode-translate|rotate|scale`).
- Create: `test/sections/scene-model.test.tsx`, `test/scene/timeline.test.tsx`.

**Interfaces:**
- Consumes: `useSceneTab`, `SceneTabApi`, `sameScene` (`@zee-app/scene/useSceneTab`), `timeline/model.ts` and `usePlayback.ts` (`@zee-app/scene/timeline/...`), `LibraryPanelProps.onAddToScene` wiring (8B.7), `ShellCommands.setGizmoMode` (8B.6).
- Behaviour: picking in the viewport selects an instance; the gizmo drags live and commits once; an outside edit mid-drag wins at the drag end; Delete removes the selected instance, Escape deselects; the instance animation picker lists the object's animations and saves the pick; keys interpolate when scrubbing; playback moves the image; `zee:focus-timeline` (from the render dialog) expands and focuses the dock; testids of `TimelinePanel.tsx`, `InstanceSection.tsx` and `CameraSection.tsx` are kept.

- [ ] **Step 1: Write failing tests**: `scene-model.test.tsx` → `add to scene commits one instance`, `instance transform scrub commits once`, `delete removes the selected instance`, `the animation picker saves the pick`, `camera fov commits once`; `timeline.test.tsx` → port the assertions of `packages/app/test/TimelinePanel.test.tsx` that do not depend on the old markup (key add, key move, scrub, play/pause, expand state in localStorage).
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- scene-model timeline` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): scene Model tab, gizmo modes and timeline dock`

---

### Task 8B.11: Export tab, render and export dialogs, Home

**Files:**
- Create: `packages/app-toolcraft/src/zee/sections/export/ExportImageSection.tsx`, `ExportVideoSection.tsx`, `ExportModelSection.tsx` (the logic of `components/inspector/ExportSection.tsx`, keeping `export-image*`, `export-video*`, `export-model*` testids); `src/zee/dialogs/RenderDialog.tsx`, `ExportDialog.tsx` (on Toolcraft's `dialog` composite, keeping every testid of `components/RenderDialog.tsx` and `components/ExportDialog.tsx`, opened by `render-open` and `export-open`); `src/zee/home/HomeDocument.tsx` (the Home tab over the canvas: grid of cards with thumbnails, search, opens on click, testids of `home/HomeView.tsx`).
- Create: `test/sections/export.test.tsx`, `test/dialogs/*.test.tsx` (port the assertions of `packages/app/test/RenderDialog.test.tsx` and `ExportDialog.test.tsx`), `test/home/HomeDocument.test.tsx` (port `HomeView.test.tsx`).

**Interfaces:**
- Consumes: `Stage.renderImage`, `renderVideo`, `exportCurrent`; `saveBinary` (`@zee-app/workspace/client`); `useThumbnails`, `createThumbnailDeps` (`@zee-app/home/...`); presets from `zee.config.ts` through the session.
- Behaviour: renders and exports write into `renders/` and `exports/` and show the saved path; `zee.config.ts` render and video presets appear under "Workspace"; Home lists objects and scenes from the index with thumbnails and no fixed categories (it groups by folder like the Library).

- [ ] **Step 1: Write failing tests** (ported assertions plus `the Export tab and the dialog share presets`, `Home shows every state`).
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- export dialogs home` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): Export tab, render and export dialogs, Home document`

---

### Task 8B.12: Rig section and skeleton toggle

**Files:**
- Create: `packages/app-toolcraft/src/zee/sections/object/RigSection.tsx` (section `rig`), `src/zee/rig/rigTreeNodes.ts` (pure), `src/zee/rig/SkeletonToggle.tsx` (toolbar end slot, `data-testid="rig-toggle"`, `aria-pressed`, shortcut Shift+S).
- Create: `test/rig/rigTreeNodes.test.ts`, `test/rig/RigSection.test.tsx`.

**Interfaces:**
- Consumes: `Stage.rigTree: RigTreeNode[]`, `Stage.setRigVisible`, `Stage.rigVisible`, `RIG_OVERLAY_COLORS` (8A.2, landed), `HUMANOID_BONES` (engine `/rig`), `TreeControl` (8B.4).
- Produces:
  ```ts
  export function rigTreeNodes(nodes: readonly RigTreeNode[]): TreeNode[]   // nests by parent, tone per status, label `name` + humanoid slot
  export interface RigSummary { bones: number; mapped: number; unmapped: number; problems: { bone: string; message: string }[]; missing: HumanoidBone[] }
  export function rigSummary(nodes: readonly RigTreeNode[], stageProblems: readonly string[]): RigSummary
  ```
- Behaviour: the Rig section shows the kind (procedural humanoid, GLB skeleton, none), the bone tree with mapped, unmapped and problem tones matching the overlay colours, the humanoid mapping table (slot → bone, missing slots listed) and the problems list (`rig-problems`, string problems from the Stage included). Read-only in 8B (re-mapping arrives with Phase 11). The skeleton toggle is a UI preference (localStorage `zee.rigVisible`), not a file value; it is disabled in scene tabs and on objects without a rig. Selecting a bone highlights its row only (no overlay highlight in 8B).

- [ ] **Step 1: Write failing tests**: `rigTreeNodes nests the mannequin` (hips root, depth matches), `tones follow status`, `rigSummary counts and lists missing slots`; `RigSection.test.tsx` → `no rig shows the empty state`, `problems are listed`, `the toggle calls setRigVisible and persists`, `Shift+S toggles`, `the toggle is disabled without a rig`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- rig` → FAIL, implement, → PASS.
- **Commit:** `feat(app-toolcraft): Rig section with the bone tree and a skeleton toggle`

---

### Task 8B.13 [8A]: Looks and systems

**Files:**
- Create: `packages/app-toolcraft/src/zee/bridge/lookDocument.ts` (look file documents), `src/zee/bridge/overrides.ts` (pure), `src/zee/sections/visual/LookInUseSection.tsx` (top of the `look` section: the look's name, system and "Open look"), `src/zee/sections/system/SystemInfoSection.tsx`, `src/zee/library/systems.ts`.
- Modify: `src/zee/bridge/types.ts` and `index.ts` (`ZeeDocument` gains `look`; `BridgeContext.shared`), `objectDocument.ts` and `sceneDocument.ts` (status and field actions on overridden controls, section actions), `src/zee/session/documents.ts` and `session.ts` (`look` kind; `look-changed` handling through `SharedLooks`), `src/zee/library/LibraryPanel.tsx` and `tree.ts` (look and system leaves, `groups` by system), `src/zee/shell/ZeeShell.tsx` (resolve looks before `setObject`/`setScene`), `vite.config.ts`, `vitest.config.ts` and `tsconfig.json` (alias `@zee-tool/engine/node` for Node-side tests only).
- Create: `test/bridge/overrides.test.ts`, `test/bridge/look.test.ts`, `test/library/systems.test.ts`, `test/sections/look-in-use.test.tsx`, `test/session/look-changed.test.ts`.

**Interfaces:**
- Consumes (8A.3 to 8A.5): `FileLook`, `LookRef`, `isLookRef`, `applySharedLook`, `compactLook(look, shared)`, `LookFile`, `parseLookFile`, `serializeLookFile`, `SystemFile`, `WorkspaceIndex.systems|looks`, entry `system` and `look`, `findLook`, `look-changed`; `SharedLooks`, `resolveFileLook` (`@zee-app/workspace/looks`).
- Produces:
  ```ts
  /** Leaves the ref holds, as LeafPaths under `look` (params per key; background as one leaf). */
  export function overriddenLeaves(ref: LookRef): LeafPath[]
  /** The ref without one leaf (and without an emptied parent object). */
  export function resetLeaf(ref: LookRef, leaf: LeafPath): LookRef
  /** The look file with the ref's leaves applied, and the bare ref left in the asset. */
  export function applyOverridesToLook(ref: LookRef, lookFile: LookFile): { look: LookFile; ref: LookRef }
  export const LOOK_FIELD_ACTIONS = { reset: 'reset-to-look' } as const
  export const LOOK_SECTION_ACTIONS = { resetAll: 'reset-all-to-look', apply: 'apply-overrides-to-look' } as const
  export function systemGroups(index: WorkspaceIndex): { id: string; label: string; root: LibraryFolder }[]  // one per system root, nearest-ancestor membership; files outside any system under "Workspace"
  ```
- Behaviour:
  - Visual tab of an asset with `look.use`: the look-in-use row shows the look name, its system and "Open look" (opens the look file's tab). Each generated look control whose leaf is in `overriddenLeaves(ref)` gets `status: { tone: 'override', label: 'Overrides <look name>' }` and the field action "Reset to look". The `look` section gets "Reset all to look" and "Apply overrides to look" (both disabled without overrides).
  - Edits write `compactLook({ ...edited, use }, shared)` (only differing leaves). Reset writes `resetLeaf`. Apply asks for confirmation ("Apply N overrides to <look>? It changes M assets that use it."), then `commitGroup([{ look file }, { asset with the bare ref }], 'Apply to look')`. Apply is disabled with the tooltip "No look file" when the look is unknown; the UI never creates a look file.
  - An asset with an unknown look shows the 8A problem text in the look-in-use row and in the viewport.
  - A look file opens as a `look` document: the Stage shows the look on the built-in preview sphere (the style thumbnail source), the Visual tab holds the same style controls (no override markers), the Model tab shows "Used by" (assets whose index `look` is this id, each opening its tab), and the Export tab renders the preview.
  - `look-changed`: invalidate, reload every open tab whose entry's `look` matched before or after the index refresh, and refresh their thumbnails.
  - Library: with systems, the top level lists one group per system (icon `system`, label = system name, `data-testid="library-system"`) holding its folder tree with looks (icon `look`, `data-testid="inventory-row"` kind `look`); a `system.json` row opens a read-only System info document: name, id, palette swatches, skin tones, cameras (projection, fov) and the default look, all read-only in 8B.

- [ ] **Step 1: Write failing tests.**
  - `overrides.test.ts`: `marks exactly the ref leaves` (params keys, outline width, background as one leaf); `reset removes one leaf` and `drops an emptied outline`; `apply writes the look and clears the asset`; `apply keeps the look file's id and name`; `apply is disabled without a look file`.
  - `look.test.ts`: `defineToolcraft accepts every fixture look file`; `editing a look document writes the look file`; `a look document has no override markers`.
  - `systems.test.ts`: `groups entries by nearest system`; `files outside any system go under Workspace`; `an invalid system.json is a group with an error`.
  - `look-in-use.test.tsx`: `shows name and system`, `Open look opens the look tab`, `unknown look shows the problem`, `apply asks for confirmation and commits one group`.
  - `look-changed.test.ts`: `reloads tabs that use the look`, `reloads after a rename of the look id`, `leaves other tabs alone`.
  - In `packages/app-toolcraft/test/session/history-port.test.ts`: `apply to look undoes as one entry`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test -- overrides look systems look-in-use look-changed history-port` → FAIL, implement, → PASS. Then `pnpm --filter @zee-tool/app-toolcraft typecheck`.
- **Commit:** `feat(app-toolcraft): shared looks on the Visual tab, look documents and the Library by system`

---

### Task 8B.14: Port the e2e suite

**Files:**
- Create: `packages/app-toolcraft/e2e/helpers/test.ts` and `chromium.ts` (copies of `packages/app/e2e/helpers/*`), `helpers/workspace.ts` (re-exports `packages/app/e2e/helpers/workspace.ts` and overrides `startDev` to set `ZEE_APP_ROOT`, plus `openFromInventory`, `openSceneFromInventory`, `showInspector`, `showMaterial`, `showAnimations`, `addToScene`, `openRenderMode`, `pickRenderPreset`, `saveRender` rewritten for the new shell with the same signatures), `helpers/gltf.ts` (re-export).
- Create: one spec per row of the table below marked keep or adapt, in `packages/app-toolcraft/e2e/`. A keep spec is a byte copy with only its import paths changed. Fixtures stay in `packages/app/e2e/fixtures/workspace` until the swap.
- Split for parallel implementers: **14a** takes the specs from `animation` to `object-appears` (alphabetical), **14b** the rest.

**E2E mapping** (every current spec):

| Spec | Decision | New home or reason |
|---|---|---|
| `animation.spec.ts` | adapt | Model › Animations section and the timeline dock (8B.8, 8B.10) |
| `backend.spec.ts` | adapt | Library row and `status-badge` keep their testids; only `openFromInventory` changes |
| `character.spec.ts` | adapt | keeps "an agent-written character renders"; drops the height and style edits (CharacterPanel is not ported; Phase 11) |
| `cli-render.spec.ts` | keep | CLI only |
| `cli-scene-render.spec.ts` | keep | CLI only |
| `config.spec.ts` | adapt | material preset in Visual › Material, render preset in the render dialog, banner (8B.6, 8B.9, 8B.11) |
| `deformers.spec.ts` | adapt | Model › Deformers (8B.8) |
| `eject.spec.ts` | keep | entry files keep their names; runs against the swapped package in 8B.16 |
| `entry-motion.spec.ts` | keep | CLI only |
| `errors.spec.ts` | adapt | Library error icon and viewport placeholder keep testids |
| `explode.spec.ts` | keep | CLI only |
| `export.spec.ts` | adapt | export dialog and Export tab (8B.11) |
| `home.spec.ts` | adapt | Home document (8B.11) |
| `illustration-look.spec.ts` | keep | CLI only |
| `materials.spec.ts` | adapt | Visual › Material, one PUT per scrub (8B.9) |
| `model-reload.spec.ts` | adapt | tab reload on `model-changed` (8B.6) |
| `nodes.spec.ts` | adapt | node view host over the canvas (8B.9) |
| `object-appears.spec.ts` | adapt | Library, Model › Transform (8B.6, 8B.8) |
| `panel-motion.spec.ts` | drop | the column slide and canvas-resize motion belong to the old shell; floating panels never resize the canvas, covered by `shell.spec.ts` `collapsing a panel never resizes the canvas` |
| `phase-0-acceptance.spec.ts` | adapt | historical acceptance kept as regression |
| `phase-1-acceptance.spec.ts` | adapt | same |
| `phase-2-acceptance.spec.ts` | adapt | same |
| `phase-3-acceptance.spec.ts` | adapt | drops the character shape step (CharacterPanel); the agent writes the character's height instead and the spec checks the render changes |
| `phase-5-acceptance.spec.ts` | adapt | same flow on the new controls; eject step runs after the swap |
| `phase-7-acceptance.spec.ts` | keep | `?render=` harness |
| `phase-8a-acceptance.spec.ts` (8A.9) | adapt | open tab reload and the undo of a Visual edit on the new shell |
| `procedural.spec.ts` | adapt | Library open and viewport only |
| `render-dialog.spec.ts` | adapt | render dialog (8B.11) |
| `rig-overlay-webgpu.spec.ts` | keep | `?render=` harness, opt-in |
| `rig-overlay.spec.ts` | keep | `?render=` harness |
| `rig-problems.spec.ts` | adapt | Object info warnings and Rig › Problems (8B.8, 8B.12) |
| `scene-errors.spec.ts` | adapt | per-instance errors in the Instance section (8B.10) |
| `scene.spec.ts` | adapt | add to scene, pick, gizmo drag, outside edit mid-drag (8B.10) |
| `shader-module.spec.ts` | adapt | Visual › Material module params (8B.9) |
| `styles.spec.ts` | keep | `?render=` harness |
| `timeline.spec.ts` | adapt | timeline dock (8B.10) |
| `undo.spec.ts` | adapt | toolbar undo, Cmd+Z and `history-notice` (8B.5, 8B.6) |
| `video.spec.ts` | adapt | render dialog video and GIF modes (8B.11) |
| `webgpu.spec.ts` | adapt | opt-in; Library row and `status-badge` only |

- [ ] **Step 1: Port** each spec, keeping its assertions. Where an assertion depends on a removed element, replace it with the nearest equivalent and note it in the spec's header comment.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test:e2e` → PASS (the opt-in WebGPU specs skip without `ZEE_WEBGPU_CHROMIUM`). Report the slowest five specs and the suite time next to the old app's.
- **Commit:** `test(app-toolcraft): port the e2e suite to the Toolcraft shell`

---

### Task 8B.15: Phase 8B acceptance

**Files:**
- Create: `packages/app-toolcraft/e2e/phase-8b-acceptance.spec.ts`.

**Interfaces:**
- Consumes: the fixture workspace plus `init --template illustration-system` (8A.7) and a second system `brand/` with an object using `look: { use: 'flat-vector' }`, as in 8A.9.

- [ ] **Step 1: Write the spec** (one dev server):
  - `the shell is Toolcraft's`: full-bleed canvas under the floating Library, controls, toolbar and tab strip; the Library lists the systems `Workspace`, `brand` and `illustration` with their folders and look files, and no fixed category names.
  - `one PUT per gesture on every control kind`: slider drag, `zeeVec3` scrub, typed number, select, switch, colour, arrow step each make exactly one PUT; Escape during a drag makes none; a style switch makes one and the remount none.
  - `undo after five style switches restores the file text` (repeat three times in the spec).
  - `an override shows its marker and resets to the look`: change outline width on `badge`; the field shows the override marker; "Reset to look" removes the leaf (file text equals the original).
  - `apply overrides to look updates the other asset`: override on `badge`, apply; `flat-vector.look.json` holds the value, `badge` holds a bare ref, the `cube` tab (open in the background) re-renders with it, and one Cmd+Z restores both files.
  - `a look file opens as a document`: open `flat-vector` from the Library, change the background, and the `badge` and `cube` thumbnails change.
  - `the Rig section and skeleton toggle`: a character's Rig section lists the bones, Shift+S shows the overlay (viewport pixels change) and a PNG render is identical with it on and off.
  - `system info is read-only`: the illustration system shows its palette and cameras with no editable control.
  - `no create or import UI`: no button or menu item named New, Create, Import, Upload, Add file, Rename or Delete in the shell, and dropping a file on the canvas writes nothing.
  - `the headless render page stays bare`: `?render=objects/badge.object.json&preset=<smallest png>` loads no `/src/toolcraft/` module (network log) and fills `window.__zeeRenderChunks`.
- [ ] **Step 2: Run** `pnpm --filter @zee-tool/app-toolcraft test:e2e -- phase-8b-acceptance` → PASS. Report its timings.
- **Commit:** `test(e2e): Phase 8B acceptance on the Toolcraft shell`

---

### Task 8B.16: Swap to one app package

**Files:**
- Move (with `git mv`) the reused modules from `packages/app/src` into `packages/app-toolcraft/src` (`workspace/`, `state/history.ts`, `state/gesture.ts`, `keyboard.ts`, `extend/`, `vite/`, `RenderView.tsx`, `home/` modules in use, `nodes/`, the inspector model helpers and `PresetPreview.tsx`, `scene/useSceneTab.ts`, `scene/timeline/model.ts`, `usePlayback.ts`, the viewport helpers), replace every `@zee-app/` import with a relative one, and move `packages/app/e2e/fixtures/` to `packages/app-toolcraft/e2e/fixtures/` (update `FIXTURE_WORKSPACE`, `scripts/style-sheet.mjs`, `packages/cli/test/examples.test.ts`, README).
- Move the reused tests from `packages/app/test` that cover moved modules (`history`, `workspacePlugin`, `homeThumbnails`, `graphReducer`, `useSceneTab`, `workspacePresets`, `viewportFraming`, `inspector/lookModel`, `inspector/styleModel`, `look-sharing` from 8A.5) and drop the tests of deleted components (listed in the commit body).
- Delete `packages/app`, then `git mv packages/app-toolcraft packages/app`. Rename the package to `@zee-tool/app` (not private), set `exports["./vite"]` and `files` as the old package had (`src`, `index.html`, `vite.config.ts`, `tsconfig.json`, `dist-node`, plus `FORK.md`, `LICENSE.md`, `NOTICE.md`), add `tsconfig.node.json` and `build:node` for `src/vite/**` and `src/extend/loadConfig.ts`.
- Modify: `packages/cli/src/commands/dev.ts` (remove `ZEE_APP_ROOT` or keep it documented as a developer override; decide by `pnpm pack:check` needs, default remove), `packages/cli/src/commands/eject.ts` (dependency list from the new package; EJECTED.md mentions FORK.md), root `package.json` scripts (`predev`, `styles:sheet`), `scripts/pack-check.mjs` (unchanged package names; check the installed app serves and the ejected app builds), root `tsconfig.json` references.
- Modify docs: `CLAUDE.md` (Repository layout: the app is a Toolcraft runtime fork with `src/toolcraft/**` vendored and `src/zee/**` ours, FORK.md rule; UI conventions: Toolcraft shell with floating panels; data flow: the session commit; Commands unchanged), `README.md` (screenshots regenerated with `zee-tool render`, shell description), `docs/REFERENCES.md` (Toolcraft row from "reference" to "forked runtime, 0.0.26"), `skills/zee-ui/SKILL.md` and its mirror in `examples/zee/skills/` (panels and tabs named as in the new shell; agents still act through files), the systems design doc section 6 only if a decision changed.
- Create: `packages/app/e2e/render-parity.spec.ts`. Before the swap, the controller renders every fixture object with `zee-tool render --preset <smallest png>` into `packages/app/e2e/fixtures/render-baseline/` (committed in this task); the spec renders again after the swap and compares bytes.

- [ ] **Step 1:** `rg -n "@zee-app/|app-toolcraft" packages scripts docs CLAUDE.md README.md` returns only FORK.md history lines and this plan.
- [ ] **Step 2: Run** `pnpm install` (controller), `pnpm typecheck && pnpm test && pnpm build`, `pnpm test:e2e` (full suite, including `render-parity`, `cli-render`, `eject`, `phase-8a-acceptance` and `phase-8b-acceptance`) and `pnpm pack:check` → PASS. Report the packed size of `@zee-tool/app` next to the old one.
- **Commit:** `feat(app)!: the Toolcraft fork becomes @zee-tool/app; the old shell is removed`

---

## Parity table (current app surface → new home)

| Current surface (`packages/app/src`) | New home | Task |
|---|---|---|
| `App.tsx` shell, `commitFile`/`commitObject`/`commitScene`, `reload*`, `lastSaved`, gestures set | `zee/session/session.ts` (`commit`, `commitGroup`, `reload`, gesture holds) | 8B.5 |
| `App.tsx` document shortcuts, `keyboard.ts` | `zee/shell/shortcuts.ts` (one owner, runtime shortcuts off by E15) | 8B.6 |
| `state/tabs.ts` | `zee/session/documents.ts` (adds the `look` kind) | 8B.5, 8B.13 |
| `state/history.ts` | reused, `ToolcraftHistoryPort` adapter, groups | 8B.5 |
| `state/gesture.ts` | reused by custom sections; generated controls use E10 phases | 8B.2, 8B.5 |
| `state/layout.ts` (`LayoutStore`, widths, collapse, hidden, grid, quality, theme) | runtime panel state + `PanelMemory`; grid, quality and theme as toolbar preferences; column widths dropped (floating panels) | 8B.5, 8B.6 |
| `components/TopBar.tsx`, `TabStrip.tsx` | document tab strip + runtime toolbar with Zee slots | 8B.6 |
| `components/PanelResizer.tsx`, `ChromePresence.tsx`, `ui/motion.ts` layout motion | dropped: runtime panels drag, snap and collapse with their own motion | 8B.6 |
| `components/Library.tsx` | `zee/library/LibraryPanel.tsx` (folder tree, later by system) | 8B.7, 8B.13 |
| `home/HomeView.tsx` + thumbnails | `zee/home/HomeDocument.tsx`, thumbnail modules reused | 8B.11 |
| `components/Viewport.tsx`, `useStageFit.ts`, `stageView.ts`, `viewportFraming.ts` | `zee/viewport/*` | 8B.6 |
| `components/CanvasControls.tsx` (play, navigate, reset, frame, zoom, projection, help, gizmo modes) | toolbar items and viewport overlay; gizmo modes in the toolbar start slot | 8B.6, 8B.10 |
| axis gizmo, `FpsChip.tsx` | viewport overlays (`axis-gizmo`, `status-badge`) | 8B.6 |
| `components/ViewMenu.tsx` (grid, quality) | toolbar `view-menu` | 8B.6 |
| `components/ConfigBanner.tsx`, `extend/*` | `zee/shell/ConfigBanner.tsx`, `extend/*` reused | 8B.6 |
| `components/Inspector.tsx` (Model, Visual, Export tabs, title, notices) | `ControlsPanel` with the E13 header tabs, title and kind | 8B.6 |
| `inspector/ObjectTabs.tsx` `ObjectInfoSection` | `sections/object/InfoSection.tsx` | 8B.8 |
| `components/TransformSection.tsx` | generated `zeeVec3` controls | 8B.3, 8B.4 |
| `inspector/MotionSection.tsx` | `sections/object/MotionSection.tsx` | 8B.8 |
| `components/AnimationSection.tsx` | `sections/object/AnimationsSection.tsx` | 8B.8 |
| `components/DeformerSection.tsx` | `sections/object/DeformersSection.tsx` | 8B.8 |
| Rig text in Model › Advanced | `sections/object/RigSection.tsx` + skeleton toggle | 8B.12 |
| `components/CharacterPanel.tsx`, `inspector/CharacterSection.tsx` | dropped; characters open with the generic sections (Phase 11 rebuilds them) | — |
| `inspector/StylePanel.tsx`, `PresetPreview.tsx`, `styleModel.ts`, `lookModel.ts`, `DirectionPad.tsx` | `sections/visual/StyleSection.tsx` + generated `look.<group>` sections; direction pad as a kit control inside the light group | 8B.9 |
| `inspector/LookSection.tsx`, `ExplodeSection.tsx`, `LightSection.tsx` | `sections/visual/*` | 8B.9 |
| `components/MaterialSection.tsx`, `ParamField.tsx`, `nodes/*` | `sections/visual/MaterialSection.tsx`, node view reused over the canvas | 8B.9 |
| `inspector/SceneTabs.tsx`, `scene/sections/*` | `sections/scene/*` and `sections/visual/*` | 8B.9, 8B.10 |
| `scene/useSceneTab.ts` | reused through `SceneController` | 8B.10 |
| `scene/TimelinePanel.tsx`, `scene/timeline/*` | `zee/scene/TimelineDock.tsx` in the runtime timeline panel; model and playback reused | 8B.10 |
| `inspector/ExportSection.tsx` | `sections/export/*` | 8B.11 |
| `components/RenderDialog.tsx`, `ExportDialog.tsx` | `zee/dialogs/*` on Toolcraft's dialog | 8B.11 |
| `RenderView.tsx` (`?render=`) | reused, bare, moved at the swap | 8B.6, 8B.16 |
| `vite/workspacePlugin.ts`, `workspace/client.ts` | reused (PUT answers the stored text), moved at the swap | 8B.5, 8B.16 |
| `ui/*` (tokens, Button, Slider, Select, Panel, Gallery and the rest) | replaced by `src/toolcraft/ui/**` and the Zee control kit; deleted at the swap; the `?ui=gallery` dev page is dropped | 8B.4, 8B.16 |
| (new) look in use, override markers, reset and apply to look, look documents | `sections/visual/LookInUseSection.tsx`, `bridge/overrides.ts`, `bridge/lookDocument.ts` | 8B.13 |
| (new) system info | `sections/system/SystemInfoSection.tsx` | 8B.13 |

## Spec mapping

| Systems design doc | Where |
|---|---|
| §2 Goal "the UI is a Toolcraft fork acting as a view over the files" | 8B.1 to 8B.6 (fork, bridge, session, shell) |
| §2 Anti-goal "a look resolved in memory that differs from what the files say" | 8B.13 (edits through `compactLook` against the shared look; Review Focus 4) |
| §2 Anti-goal "fixed categories in the app" | 8B.7 (`buildLibraryTree`), 8B.11 (Home by folder), 8B.13 (systems) |
| §3 System, Look, Group (folders), Asset | 8B.13 (Library by system, look documents, system info), 8B.7 (folders) |
| §5 "The UI is a fork of the Toolcraft runtime" [M]; "The Toolcraft shell as it is" [Z] | 8B.1, 8B.6 |
| §5 "The agent creates, the person adjusts" [Z] | Global Constraints (no create or import UI), 8B.15 `no create or import UI` |
| §6 8B: spike proves the bridge, external persistence, history port, `/__zee/*` plugin, full-screen canvas | 8B.3, 8B.5, 8B.6 (ported from the spike) |
| §6 8B: prune the gate tooling | 8B.1 |
| §6 8B: library tree of systems and folders | 8B.7, 8B.13 |
| §6 8B: document tabs | 8B.6 |
| §6 8B: Model, Visual and Export controls | 8B.8, 8B.9, 8B.10, 8B.11 |
| §6 8B: per-field look overrides with "back to look" and "apply to look" | 8B.2 (E12), 8B.13 |
| §6 8B: bone tree | 8B.12 |
| §6 8B: the old app goes once the ported e2e suite passes | 8B.14, 8B.16 |
| §7 Risk "fork size" | 8B.1 prune and size report, FORK.md |
| §7 Risk "Toolcraft dynamic schema" (fallback: our own look control) | 8B.6 remount budget e2e; if p50 exceeds 250 ms, the `look.<group>` sections become one `zeeSection` custom control without a remount (decision for the controller, not a silent switch) |

## Decisions this plan takes (not in the inputs)

- The new package is `packages/app-toolcraft` named `@zee-tool/app-toolcraft` (private) until the swap, then `packages/app` named `@zee-tool/app`. Entry files keep the old names (`src/main.tsx`, `src/App.tsx`, later `src/RenderView.tsx`).
- Reuse during the transition goes through an `@zee-app/*` source alias plus `@zee-tool/app` as a workspace dependency (for `/vite`), and the CLI's `resolveAppRoot` honours `ZEE_APP_ROOT` so e2e can serve the new package.
- The engine dist versus source drift is closed at the protocol: a JSON PUT answers with the text the server stored, and history records that text. The client never needs to canonicalize the same way as the server.
- `History` gains entry groups so "Apply overrides to look" undoes two files in one step.
- One `ToolcraftRoot` for the active document, keyed by a schema key that ignores lists; lists, galleries, graphs and trees are custom section controls reading the session, so edits there never remount. Panel offsets, section collapse and scroll persist in localStorage (`zee.panels.v1`).
- Home stays as the pinned first document (thumbnail grid over the canvas), grouped by folder.
- The render and export dialogs are kept (rebuilt on Toolcraft's dialog) next to the Export tab, so their e2e coverage carries over; the toolbar opens them.
- The scene timeline is Zee's own timeline rebuilt inside the runtime's `timeline` floating panel; the runtime's keyframe timeline is not used.
- The skeleton toggle is a UI preference (localStorage), not a file value, with the shortcut Shift+S. The Rig section is read-only in 8B.
- A look file document previews the look on the built-in style-thumbnail sphere, and its Model tab lists the assets that use it.
- System info is a read-only document opened from the system row.
- Column widths (`PanelResizer`), the column slide motion (`panel-motion.spec.ts`) and the `?ui=gallery` page are dropped with the old shell.
- Inter (OFL-1.1) is kept as a font dependency and recorded in REFERENCES as such; it is not an asset under `assets/`.
- The repository keeps TypeScript 5.9; if the vendored runtime needs 6, 8B.1 stops and reports instead of bumping.
