# Zee Tool — design document

Status: approved direction, pre-implementation. Date: 2026-11-24.
This document is the source of truth until code exists. `CLAUDE.md` summarizes it; `docs/REFERENCES.md` credits everything external.

## 1. Intent

Zee Tool is an open-source toolkit for producing 3D assets with AI assistance: illustrations for apps, characters for games, icons for interfaces, animated loops for social media, and the 3D files behind them. It is distributed as a repository and as an npm package runnable with `npx`.

The person using it is a designer, creative or game artist, not a 3D technical artist. They direct an AI agent (Claude Code, Codex or any other) that does the heavy modelling, rigging, animation and shader work through skills. They then fine-tune the result in a simplified, Figma-like interface. Everything they produce lives as files in the repository where the tool runs, so it is versioned, reviewable and reusable by the same agents.

Why now: agents can already write Three.js competently, but there is no shared place where their output becomes a reviewable, editable, exportable asset. Zee Tool is that place.

## 2. Goals, non-goals, anti-goals

**Goals**

- An agent with no 3D background in the conversation can produce a professional-quality object, character, shader or render by following Zee Tool skills.
- A human can open what the agent produced, understand it in seconds and adjust it with direct manipulation.
- Output is industry-standard: GLB first, plus images, video, GIF and secondary 3D formats.
- Harness-agnostic: skills work in Claude Code, Codex, Cursor or any agent that reads Markdown instructions and runs a CLI.
- Every base asset and library is open source with a permissive license and is credited.

**Non-goals**

- Replacing Blender or Maya. Zee Tool is a simplified production tool, not a general DCC.
- Sculpting, retopology or UV unwrapping by hand.
- Hosting, accounts, collaboration servers. It runs locally.
- Calling AI model APIs from inside the app. The agent is external and talks through files and the CLI.

**Anti-goals** (failure even if it technically works)

- An interface that needs a tutorial. If a Figma user cannot find the right drawer, the UI failed.
- Assets that only the UI can read. Everything must be readable and writable by an agent as plain files.
- Shipping or depending on assets whose license forbids redistribution (Mixamo, Ready Player Me).
- Lock-in to one agent vendor.

## 3. Constraints

- Three.js is the rendering base. No other engine.
- The UI uses the Toolcraft stack (React, Vite, Tailwind, Base UI) and borrows its visual language, but the shell (inventory, tabs, drawer, viewport) is Zee Tool's own code (see `docs/superpowers/spikes/2026-11-24-toolcraft-fit.md`). What Toolcraft does not cover follows Apple Human Interface Guidelines.
- Must run on a laptop with integrated graphics at interactive frame rates for typical assets.
- Must work offline once installed, except for optional asset downloads.
- Code, documentation and skills are written in English.

## 4. Approaches considered

### 4.1 Artifact generator vs running app vs hybrid

| Approach | Description | Trade-off |
|---|---|---|
| Skills only | Skills produce 3D files and renders through headless scripts; no UI | Simplest; loses visual fine-tuning, which is the core promise to designers |
| App only | A full application with embedded AI calling model APIs | Most integrated; ties to a vendor, loses harness-agnosticism |
| **Hybrid (chosen)** | A local app that watches files in the repo; agents write files, the app reloads live, the human edits in the UI and the app writes back to the same files | Needs a well-defined file format early; keeps agents agnostic and humans in the loop |

Toolcraft itself assumes the hybrid model (a local dev server plus agent skills), which made it the natural fit.

### 4.2 Distribution: copy everything vs workspace vs workspace + eject

| Approach | Description | Trade-off |
|---|---|---|
| Copy everything (Toolcraft style) | `npx` copies the whole app into the user's repo | Unlimited customization; engine fixes never reach users; agent context polluted with tool code |
| Workspace only | `npx zee-tool init` creates `zee/`; engine is an npm dependency; customization only through an extension API | Clean updates and small agent context; a hard ceiling on customization |
| **Workspace + eject (chosen)** | Workspace by default; `npx zee-tool eject` (or `init --eject`) copies the app source into `zee/app/` as a one-way move | Light start, full control when needed; the extension API must exist early so eject stays rare |

Toolcraft copies everything because in its model the generated app *is* the product and diverges from the starter on day one. In Zee Tool the product is the user's assets; the engine is shared infrastructure that should keep receiving updates.

## 5. Conceptual model

A deliberately simplified reading of classic 3D tools such as Maya.

- **Stage**: the 3D space shown in the viewport where a composition is assembled. One stage per open tab.
- **Two kinds of files**
  - **Object** (`*.object.json` plus referenced GLB and shader modules): a self-contained asset. Holds mesh references, materials/shaders, an optional **rig** (skeleton), optional **deformers** (lattice, blend shapes/morph targets, simple bend/twist), and its own **animations and loops**.
  - **Scene / Composition** (`*.scene.json`): instances of objects with transforms, a camera set, lighting, environment, post-processing, render settings, and scene-level animations and loops. A scene's timeline can drive object loops or let them run on their own.
- **Render target**: either a scene or a single object (with a default studio setup) can be rendered.
- **Character**: an Object subtype created from a rigged, parametric base mesh. Parameters: height, weight/build, gender presentation, style (disney/stylized, realistic, videogame/low-poly). Ships with basic loops (idle, walk, run, jump) retargeted onto the chosen base.
- **Inventory**: every object and scene in the workspace (`zee/`), shown in the left panel, opened in tabs.
- **Presets**: named JSON for shaders (toon/cel, pixel, matcap, clay, glass, PBR studio), lighting (three-point, softbox, rim, HDRI studio, outdoor), cameras (front/side/top/iso, perspective/orthographic) and render output (Instagram post/reel, X, LinkedIn, App Store screenshot, 1080p/4K video, ProRes-like high-bitrate master, GIF).

## 6. Architecture

pnpm monorepo:

```
packages/engine    Three.js core: loaders, object/scene schema, shader presets (TSL),
                   rig and retarget, deformers, animation, exporters, headless renderer.
                   No React. Runs in browser and in Playwright.
packages/app       UI on the Toolcraft stack, own shell: viewport, drawers, inventory, tabs, timeline,
                   shader and lighting panels, render dialog. Depends on engine.
packages/cli       `zee-tool` binary: init, dev, render, export, eject, assets fetch.
skills/            Harness-agnostic SKILL.md files and hooks for agents.
assets/base/       Redistributed CC0 base meshes, rigs, loops, HDRIs, matcaps,
                   each with a LICENSE file next to it.
docs/              This spec, REFERENCES.md, user docs.
```

User workspace created by `init`:

```
zee/
  zee.config.ts     extension entry: presets, panels, exporters, hooks
  objects/          *.object.json + *.glb + shader modules
  scenes/           *.scene.json
  shaders/          TSL modules shared across objects
  presets/          user presets (same schema as built-ins)
  renders/          output (gitignored by default)
  skills/           copies of Zee Tool skills the user may edit
```

**Data flow.** The agent writes or edits files in `zee/`. A file watcher in the dev server reloads the affected tab. The human adjusts values in the UI; every change is written back to the same JSON/TS files through the engine's schema layer, so the agent sees the human's edits on its next read. There is no state that lives only in memory. Undo/redo operates on file-level patches.

**Extension API** (`zee.config.ts`): register presets, right-drawer panels, exporters, render hooks and skills. Anything beyond that is a case for `eject`.

**Optional MCP server** (later phase): expose the running scene to agents for inspection (scene tree, materials, frame capture), modelled on threejs-devtools-mcp and blender-mcp. Files remain the canonical interface.

## 7. Technical decisions (maintainer calls, correctable)

| Area | Decision | Why |
|---|---|---|
| Renderer | `WebGPURenderer` with automatic WebGL2 fallback | Future-proof; TSL compiles to both WGSL and GLSL |
| Shaders | TSL node materials only; no `ShaderMaterial`, no `onBeforeCompile` | Serializable graphs that agents can read and write; works on both backends |
| Post-processing | three.js node-based render pipeline | Same reason; pmndrs/postprocessing is WebGL-only |
| Mesh format | GLB is canonical. OBJ/STL/PLY via three.js exporters. USDZ static via USDZExporter. FBX best-effort via third-party exporter or Blender headless in CI | glTF is what every engine imports; FBX SDK is proprietary |
| Export pipeline | GLTFExporter then glTF-Transform (prune, dedup, weld, quantize, Draco or meshopt, KTX2) | Industry-standard optimization in JS |
| Geometry ops | three-mesh-bvh and three-bvh-csg; Manifold as fallback for watertight results | Fast and MIT; Manifold when robustness matters |
| Humanoid contract | VRM-style bone map via three-vrm; retarget with SkeletonUtils plus our own fixes | Standardized names make retargeting between bases and loops reliable |
| IK | three.js CCDIKSolver first; evaluate FABRIK libs if needed | Ships with three.js |
| Image export | Canvas to PNG/WebP/JPG at configurable resolution and supersampling | Built in |
| Video / GIF | WebCodecs through mediabunny (or CCapture v2); GIF through gifenc | Native speed, no 20 MB WASM; ffmpeg.wasm only as opt-in |
| Headless render | Playwright + Chromium with WebGL2 | WebGPU headless still unreliable; headless-gl only for unit tests |
| Tests | Vitest for engine; Playwright for render snapshots and UI | Standard for the stack |
| Package manager | pnpm workspaces | Monorepo ergonomics |

## 8. Agent harness

- Skills live in `skills/<name>/SKILL.md` with optional `references/` and `scripts/`. They follow the Agent Skills format (frontmatter `name`, `description`, body) so Claude Code, Codex and others can load them. No skill may depend on a vendor-specific tool; everything goes through files and `zee-tool` CLI commands.
- Initial skill set: `zee-object` (author/edit object files), `zee-mesh` (procedural and CSG modelling), `zee-shader` (TSL presets and custom graphs), `zee-rig` (skeletons, weights, retarget), `zee-animate` (clips, loops, timing), `zee-scene` (composition, lighting, cameras), `zee-render` (image/video/GIF presets), `zee-export` (industry formats), `zee-character` (character generator), `zee-ui` (for agents extending the app itself, inherits Toolcraft's skills).
- Hooks: a pre-commit/pre-export validation that runs `zee-tool validate` (schema, missing files, license entry present, polygon and texture budgets) and a render smoke test for scenes.
- Base material for the skills: three.js `llms-full.txt`, cloudai-x/threejs-skills (MIT), and our own schema docs. Skills are rewritten, not copied, and credited in `docs/REFERENCES.md`.

## 9. Character generator

- Base meshes: Quaternius Universal Base Characters (stylized/videogame), MakeHuman/MPFB2 hm08 (realistic), KayKit (cartoon). All CC0, stored under `assets/base/characters/<source>/` with their license.
- Parametrization: blend-shape sets per base for height, build, facial proportions; style is a base-mesh choice plus a shader preset; gender presentation is a blend-shape axis, not a binary switch.
- Loops: Quaternius Universal Animation Library and KayKit Character Animations, retargeted onto each base through the VRM-style bone map at build time; the result is cached as GLB.
- Output is a regular Object file, so everything else (scenes, renders, exports) applies unchanged.

## 10. Interface

- Layout: left panel inventory (objects, scenes, presets); center viewport with tabs; right drawer with contextual parameters (Figma-style sections); bottom timeline when the selection has animation.
- Viewport: selection, transform gizmos, camera presets (front/side/top/iso), perspective/orthographic toggle, grid, always-visible FPS/frame-time indicator.
- Tabs: only the active tab renders; inactive tabs keep state but suspend their render loop and release GPU resources on a timeout.
- Shaders: preset bar (simple mode) and node view (advanced mode) over the same TSL graph.
- Scene settings: lighting presets, environment (HDRI), camera, post-processing.
- Render dialog: output preset, resolution, duration, frame rate, format, quality, transparent background, supersampling; progress with cancel.
- Every component has every state: empty, loading, error, disabled, hover, focus, active, selected. Keyboard-first where Figma users expect it (V, H, Space-drag, Shift-selection, Cmd/Ctrl+Z).

## 11. Left to the builder

- Exact JSON schemas for Object and Scene (versioned, with migrations).
- How TSL graphs are serialized for the node view.
- Undo model details and conflict handling when the agent and the human edit the same file.
- Tab suspension thresholds and GPU memory budget.
- Whether `three-live` is used for agent-side preview without a browser.
- npm package name (codename `zee-tool` until confirmed).

## 12. Roadmap

| Phase | Scope | Done when |
|---|---|---|
| 0 | Monorepo, Toolcraft app scaffold, engine with Object schema, viewport with camera presets and FPS, inventory and tabs, file watcher, `init`/`dev` | An agent writes an `*.object.json` referencing a GLB and it appears in a tab |
| 1 | TSL shader presets, simple/advanced shader panel, image render with output presets, `render` CLI | A toon-shaded object is rendered to a 1080×1080 PNG from the CLI and the UI |
| 2 | Scene files, lighting presets, HDRI environments, timeline, video and GIF export | A looping scene is exported to MP4 and GIF with a social preset |
| 3 | Rigs, deformers, animation clips and loops, retargeting, `zee-rig` and `zee-animate` skills | A Quaternius base runs a retargeted walk loop inside a scene |
| 4 | Character generator with parametric bases and basic loops | A designer creates a stylized character from sliders and renders a turntable |
| 5 | Industry export (glTF-Transform pipeline, USDZ, OBJ/STL/PLY, FBX best-effort), extension API, `eject`, optional MCP | Exports open correctly in Blender, Unity and Quick Look; a user ejects and keeps working |
