# Spike 8B report: Zee Tool on a pruned fork of the Toolcraft runtime

Date: 2026-11-27. Throwaway spike. Nothing here goes into the repo.

## Where everything is

Paths are relative to the scratchpad `/private/tmp/claude-501/-Users-pedrosantanna-Development-zee-tool/7dd5c3fd-a1d3-4fc2-b1a7-17f05d936bdd/scratchpad/`:

- `toolcraft-fork/`: the fork, copied from `toolcraft-fit/` with `cp -a`. The copied `node_modules` worked; `pnpm install --offline` was run only after bumping three.
- `fork-ws/`: copy of `examples/zee`, which the dev server serves.
- `fork-evidence/`: screenshots, `scenario.json` (measured values and console output), `build.log`, `dev.log`, `define-cost.txt`, `index.json`.
- `fork-tools/`: Playwright drivers (`scenario.mjs`, `shell.mjs`, `undo-dbg.mjs`) using the headless shell at 1440×900, SwiftShader, and the WebGL2 fallback.
- Zee code inside the fork: `toolcraft-fork/src/zee/` (bridge, viewport, library and tab strip, vec3 control, file history, workspace client, two vitest files).

The dev server ran on port 3011 and was stopped after each use. The workspace file the scenario edits (`toon-torus.object.json`) was restored afterwards.

## Results per step

| Step | Status | Evidence |
| --- | --- | --- |
| 1 Prune | **Pass** | `tsc --noEmit` exits 0, `pnpm build` exits 0 (`build.log`) and `pnpm dev` serves (`dev.log`). No integrity manifest, checker or gate scripts are left. The desktop gate is gone: `main.tsx` imports the bootstrap directly. |
| 2 Dev plugin | **Pass** | The compiled `packages/app/dist-node/vite/workspacePlugin.js` is imported from `vite.config.ts`. `GET /__zee/index` answers (`index.json`: every example object and scene). The engine (root, `/stage`, `/mesh`, `/rig`) is aliased to repo source. Every `three`, `three/webgpu`, `three/tsl`, `three/addons/*` and `three/examples/jsm/*` import (fork runtime, engine and their deps) resolves to the repo's `node_modules/.pnpm/three@0.187.0`. The fork's own pins were bumped to three/@types/three 0.187.0, and the runtime typechecks against r187. |
| 3 3D canvas | **Pass** | `ZeeViewport` is a full-bleed host that mounts a `Stage` per tab; no `CanvasShell` is mounted. Drag orbits: camera `[1.973,1.973,1.973]` → `[1.167,1.596,2.787]`. Wheel zooms: → `[0.578,1.162,2.462]`. Orbit makes 0 PUTs. The object loads through `/__zee/file` and `/__zee/asset`. Screenshots: `s3-two-tabs-torus.png`, `s3-after-orbit-wheel.png`. |
| 4 Document bridge | **Pass** | `documentToToolcraft(file, STYLE_CATALOG)` returns a definition, values, a target↔param map and a `schemaKey`. It builds Transform (custom `zeeVec3` control ×3), a Look section (style select plus the style's `primary` params) and one collapsible section per param group (Key light, Outline, Shadow, Background, Material, Post…). Numbers map to slider, colours to color, booleans to switch, selects to select. `applyToolcraftValues` is the inverse. Vitest: `defineToolcraft` accepts all 31 example objects and all 20 styles, and every object round-trips unchanged (`src/zee/bridge.test.ts`, 3/3). `ToolcraftRoot` is mounted with `persistenceAuthority="external"` and `persistence.storage: "none"`. |
| 5 Write-back, external change, undo | **Pass, one flake** | Live: dragging the Sun azimuth slider (−30 → 104) changes the Stage look during the drag (`s5-after-slider.png`). It makes 0 PUTs during the drag and exactly 1 at pointerup, and the disk gets `look.params["light:key.azimuth"]=104`. External: writing `transform.position=[1.5,0.25,-0.5]` to disk updates the inputs (`1.5, 0.25, -0.5`) and the Stage object position (`s5-after-external-edit.png`). Style select: 1 PUT and a remount with the new style's params, with no breakage across Clay → Pixel → Toon → Felt → Source → Clay (`s5-after-style-clay.png`). Undo: Cmd+Z restores the file text exactly (`undoRestored: true`, slider back to −30). Cmd+Z after a style switch reverts the style. Ctrl+Z works too (`undo-dbg.mjs`). History probe in the last run: depth 5, 0 skipped, 0 canonicalization mismatches. **Flake:** in 1 of 3 full runs, the final Cmd+Z after five style switches made no PUT and the style stayed. It did not reproduce in the next run or in the focused debug script. Not root-caused. |
| 6 Shell | **Pass** | The Library is a runtime floating panel (new panel id `library`, folder tree from the index, collapsible folders, selected state). A document tab strip sits above the canvas with two open files. The runtime Controls panel is on the right and the runtime toolbar (undo/redo wired to the file history) at the bottom. `s6-shell-1440x900.png` (Stack of Books, Illustration style) and `s6-shell-tab2-1440x900.png` (Toon Torus tab). No console errors. |

I looked at every screenshot listed above before marking the step.

### Remount cost on a style change

- `documentToToolcraft` plus `defineToolcraft`, in Node: 0.4–3.2 ms per style, for 11 to 79 params (`define-cost.txt`).
- Full remount of `ToolcraftRoot`, from schema rebuild to the new root's first effect, measured in the browser (headless SwiftShader, with the WebGL2 stage rendering on the same thread):

| Transition | Time |
| --- | --- |
| Clay | 215 ms |
| Pixel | 156 ms |
| Toon | 166 ms |
| Felt | 236 ms |
| Source | 81 ms |
| Clay | 231 ms |
| Opening a tab (books / torus) | 164 / 101 ms |

  The median is about 165 ms. Nearly all of it is the React mount of the controls panel. We did not measure on a real GPU. A remount also resets panel scroll and section collapse state.

## Every file I deleted or edited (the fork's edit list)

### Deleted

| Path | What it was |
| --- | --- |
| `scripts/` | 483 files: integrity checker, delivery, feature and perf gates, code-health, docs check, receipts, renderer-provider tooling, app-defaults plugin, free-port runner |
| `e2e/` | Playwright suites |
| `docs/`, `AGENTS.md` | Toolcraft docs and the agent contract |
| `playwright.config.ts`, `tsconfig.module-cutover.json` | Test and cutover config |
| `.toolcraft/` | Server-port file |
| `toolcraft/renderer-providers/` | VGPU provider |
| `zee-plugin/`, `src/app/zee/` | Leftovers of the 11-24 spike |
| `src/toolcraft/.toolcraft-manifest.json` | The signed manifest |
| `src/toolcraft/integrations/` | VGPU integration |
| `src/toolcraft/renderer-providers/` | Renderer-provider definitions |
| `src/toolcraft/app-defaults-validation.ts`, `src/toolcraft/app-defaults-authoring.ts` | Defaults authoring through the signed host |
| `src/app/` | Whole folder: acceptance suite, `test-evidence/`, `app-acceptance*`, `app-performance*`, `app-schema*`, `app-composition.tsx`, `app-identity.ts`, `app-defaults.json`; 103 test files |
| `src/desktop-access.ts`, `src/desktop-access.css` | The 1024px/touch refusal |

### Root files rewritten

| File | Change |
| --- | --- |
| `package.json` | Scripts reduced to `dev` (`vite --port 3011 --strictPort`), `build`, `typecheck` and `test`. `three` and `@types/three` bumped to 0.187.0. |
| `vite.config.ts` | Now holds only the Zee workspace plugin, the engine aliases, the three aliases, `server.fs.allow` for the repo and workspace, tailwind, react and `@`. The identity plugin, app-defaults plugin and renderer plugin loader are gone. |
| `tsconfig.json` | `paths` for `@zee-tool/engine{,/stage,/mesh,/rig}` pointing at engine source. Includes the engine's `render/gifenc.d.ts`, because the engine source is typechecked through the bridge imports. |
| `src/main.tsx` | Imports `./app-bootstrap` directly. |
| `src/routes/index.tsx` | Renders `<ZeeApp/>`. |

`index.html` is unchanged; it still carries the Toolcraft title and og meta.

### Runtime files edited (9)

| File | Edit | Why |
| --- | --- | --- |
| `src/toolcraft/runtime/react/timeline/timeline-keyframe-row.tsx` | `style={… as never}` | A type error that already existed in the unmodified starter: motion 11 `MotionStyle` vs csstype from `@types/react` 19.3 (`pathLength: "none"`). |
| `src/toolcraft/runtime/react/timeline/timeline-panel.tsx` | Same cast | Same cause. |
| `src/toolcraft/runtime/react/app-shell/toolcraft-root.tsx` | New optional `historyPort?: ToolcraftHistoryPort` prop; the toolbar buttons and the Cmd/Ctrl+Z handler use it instead of `createRuntimeHistoryPort(store)`. | The root had no way to take a host history. |
| `src/toolcraft/runtime/state/types.ts` | `"library"` added to `ToolcraftPanelId`, `ToolcraftPanelsState` and `ToolcraftInitialState.panels`. | New panel id. |
| `src/toolcraft/runtime/state/create-template-state.ts` | Default and merged state for `panels.library`. | New panel id. |
| `src/toolcraft/runtime/react/panel-host/panel-host-config.ts` | A `library` entry: handle drag, left/right snap, `top-12 left-2.5`. | Placement of the new panel. |
| `src/toolcraft/runtime/react/app-shell/toolcraft-browser-zoom-boundary.tsx` | `[data-zee-stage]` is exempt from the capture-phase `stopPropagation` on Ctrl/Cmd+wheel and gesture events. | Without it, trackpad pinch never reaches OrbitControls. Plain wheel was never blocked, and the canvas pan/zoom handlers are not mounted because `CanvasShell` is unused. |
| `src/toolcraft/runtime/schema/panels-schema-normalization.ts` | The runtime Setup section is dropped when it has no controls; the Defaults section (Import/Export Settings) is added only when settings transfer is enabled. | Otherwise the panel showed an empty "SETTINGS" header and the import/export buttons. |
| `src/toolcraft/runtime/schema/runtime-setup-section.ts` | `enabled: Boolean(controls) && mode !== false` | `settingsTransfer: false` was ignored. |

### Zee code (new, about 735 LOC without tests)

In `src/zee/`: `bridge.ts`, `ZeeApp.tsx`, `ZeeViewport.tsx`, `LibraryPanel.tsx` (Library panel and `TabStrip`), `Vec3Control.tsx`, `fileHistory.ts`, `workspace.ts`, plus `bridge.test.ts` and `define-cost.test.ts`.

## Size after pruning

| | Original starter | Fork |
| --- | --- | --- |
| Files (excluding `node_modules`) | 1,902 | 880 |
| `src/` | 9.6 MB | 7.5 MB (runtime 5.9 MB, ui 1.6 MB, zee 52 KB) |
| Non-test runtime + ui TS/TSX | 117,400 LOC | 115,953 LOC |
| Tests in the runtime | — | 0 |

The biggest runtime folders are:

| Folder | Size |
| --- | --- |
| `model-import/` (FBX/OBJ/PLY/STL/glTF importers and workers) | 2.6 MB |
| `react/` | 1.0 MB |
| `state/` | 432 KB |
| `modules/` | 396 KB |
| `schema/` | 300 KB |
| `testing/` | 284 KB |
| `contracts/` (largely prose decision contracts) | 256 KB |

Pruning removed tooling, not runtime. The runtime is still about 116k LOC we would own.

Production build: the main JS chunk is 2.41 MB (650 KB gzip) and the model-import worker bundle 1.25 MB, with Vite's warnings about chunks over 500 kB.

## Schema validation rules I had to relax

None in `defineToolcraft`. It accepted, as is:

- no Setup section;
- no `performanceRole` on any control;
- `canvas.enabled: false`;
- `modules: []`;
- `persistence.storage: "none"` with no reason;
- a custom control type (`defineToolcraftCustomControlType("zeeVec3")`);
- up to 79 params in one panel.

The strict rules lived in two places, and neither is in the fork's path any more:

- the deleted acceptance suite (`src/app/app-acceptance*`: section size, slider rules, control naming and so on);
- `ToolcraftApp`'s `assertToolcraftAppModulePorts` and `assertToolcraftProductSceneExportCoverage`, which the fork bypasses by composing `ToolcraftRoot`, `ControlsPanel`, `ToolbarPanel` and its own panels instead of `ToolcraftApp`.

The only schema-side edits were the two cosmetic normalisation fixes listed above (empty Setup, settings transfer). Two constraints remain:

- Targets and section ids admit only `[a-z0-9._-]`, so the bridge maps `light:key.azimuth` to `look.p.light_key.azimuth` and keeps a map back.
- Custom controls get no label row from the runtime, so `Vec3Control` draws its own.

## Dead ends and notes

- **Integrity-era limits are gone.** `three/addons` imports, a Vite plugin and an edited runtime all work once the manifest and checker are removed.
- **Pinch was blocked.** `ToolcraftBrowserZoomBoundary` stops Ctrl+wheel in capture unless the target is inside the runtime canvas. That forced runtime edit 7.
- **One three needs care.** Two three copies would come back if the alias were dropped, because engine source resolves `three` from the repo while the fork resolves its own. The spike uses regex aliases to one absolute path; in the monorepo a single pnpm-resolved three does this.
- **Two engine builds.** The Node plugin imports `@zee-tool/engine` dist, the browser uses engine source. The canonical text written by the browser and re-serialized by the server matched in every write (mismatch probe empty). Any drift between source and dist, for example while other agents edit styles, would make history entries "changed-on-disk".
- **Runtime history still records.** It keeps its own patches internally even though the toolbar and shortcut use the file history; the custom control passes `history: "skip"`.
- **Gesture end is detected by window capture `pointerdown`/`pointerup`.** Changes without a pointer (select, keys, typed numbers) write on the next microtask. The runtime exposes no gesture-end event to the host.
- **One shell capture showed a black canvas at 5 s** (books model under SwiftShader). A retake rendered. The books object also animates its parts, so captures differ.
- **No macOS `timeout` command**, and `vitest` reuses `vite.config.ts`, so the workspace plugin loads in tests. Harmless.

## Recommendation for `packages/app-toolcraft`

**Copy** `src/toolcraft/runtime/**` and `src/toolcraft/ui/**` as vendored source, plus `src/styles.css`, `app-bootstrap.tsx` and `index.html`, with the nine runtime edits above recorded in a fork edit list. Pin the starter version in `docs/REFERENCES.md`.

**Delete**:

- the same tooling the spike deleted (`scripts/`, `e2e/`, `docs/`, `AGENTS.md`, manifest, VGPU, desktop gate, `src/app/`);
- `@tanstack/react-router` (one route; mount `ZeeApp` directly).

**Candidates to delete next**, each to be checked by `tsc` after removal:

- `runtime/model-import/` (2.6 MB);
- `runtime/testing/`;
- the prose in `runtime/contracts/decision-contracts.ts`;
- layers and media modules if unused;
- the runtime export pipeline, if Zee keeps its own renderers.

**Where Zee code lives**: `packages/app-toolcraft/src/zee/`.

- `bridge.ts` stays a pure, Node-testable module. It is the only file that knows both schemas.
- The viewport, Library panel, tab strip and custom controls sit next to it.
- Do not copy the workspace client or the history. Import `packages/app/src/workspace/client.ts` and `state/history.ts`, or move them to a shared package, and put a `ToolcraftHistoryPort` adapter over the real `History`.
- Register `@zee-tool/app/vite`'s `workspacePlugin` from the CLI the same way `runDev` does, rather than from the app's `vite.config.ts`.
- Keep the engine aliases exactly as `packages/app/vite.config.ts` does, and let pnpm dedupe three (drop the starter's 0.185 pin).

## Dependencies the monorepo would gain

The repo already has react, react-dom, @base-ui/react, tailwind, three, mediabunny, @gltf-transform and meshoptimizer.

| Package | Version | Licence | Note |
| --- | --- | --- | --- |
| @dnd-kit/core | 6.3.1 | MIT | |
| @dnd-kit/sortable | 10.0.0 | MIT | |
| @dnd-kit/utilities | 3.2.2 | MIT | |
| @emotion/is-prop-valid | 1.4.0 | MIT | motion peer |
| @fontsource-variable/inter | 5.3.0 | OFL-1.1 | font; OFL rather than MIT/CC |
| @phosphor-icons/react | 2.1.10 | MIT | |
| class-variance-authority | 0.7.1 | Apache-2.0 | |
| clsx | 2.1.1 | MIT | |
| fflate | 0.8.3 | MIT | model-import only |
| lucide-react | 0.511.0 | ISC | |
| motion | 11.18.2 | MIT | |
| react-resizable-panels | 4.24.1 | MIT | |
| sonner | 2.0.8 | MIT | |
| tailwind-merge | 3.7.1 | MIT | |
| tw-animate-css | ^1.4.0 | MIT | dev; CSS |
| @tanstack/react-router | 1.170.6 | MIT | droppable |
| cross-spawn | 7.0.6 | MIT | scripts only; drop |

The starter also pins versions that differ from the engine's, and they would duplicate unless aligned:

| Package | Starter | Engine |
| --- | --- | --- |
| @gltf-transform/core, @gltf-transform/extensions | 4.4.1 | ^4.5.1 |
| mediabunny (MPL-2.0) | 1.52.2 | 1.66.4 |
| meshoptimizer | 1.2.0 | ^1.1.1 |

## Top three risks

1. **We own about 116k LOC of runtime.** Pruning removed tooling, not runtime. Most of what is left (model import, layers and media, keyframes, export pipeline, contract prose) is unused by Zee, and nothing more comes from upstream. Each further cut needs its own dependency audit.
2. **Two state models are glued together.** The runtime store is a view model rebuilt from the file. A style change remounts the root (about 80–300 ms here, and it loses panel scroll and collapse state). Gesture end comes from global pointer listeners, not runtime semantics, and the runtime keeps a dormant internal history. One undo flake after repeated remounts was not root-caused.
3. **Version and build skew.** The Node plugin canonicalizes with engine dist while the browser uses source. The starter pins older three, gltf-transform and mediabunny than the engine. Custom controls do not get runtime label rows, so 3-axis and other Zee controls must reimplement layout and the required states themselves.

## Screenshots

![Shell at 1440×900: Library panel, document tabs, 3D stage, generated controls](media/2026-11-27-toolcraft-fork-shell.jpg)

![After switching the style to clay: the controls are rebuilt for the new style](media/2026-11-27-toolcraft-fork-style-clay.jpg)
