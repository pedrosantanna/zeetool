# Zee Tool Phase 6 — UI Redesign (modern, simplified, flexible panels)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. UI tasks also load the `frontend-design:frontend-design` skill before writing UI.

**Why:** maintainer feedback on the initial version (2026-11-24): (1) the UI should look modern, like Toolcraft; (2) it imitated a classic 3D package instead of simplifying it; (3) panels cannot be resized, hidden or adjusted.

**Goal:** a canvas-first, Toolcraft/Figma-UI3-like interface where a designer can make an asset look good in a few clicks (style, color, light, motion), with every technical control still reachable one level down, and panels that resize, collapse and hide.

**Spec:** design doc section 10 stays the intent; this plan replaces its visual and layout details.

## Design direction (controller calls, correctable by the maintainer)

- **Canvas first.** The viewport fills the window behind everything. Default background: soft vertical gradient (theme tokens) with a contact shadow under the content; the grid is off by default (toggle in the view menu, key `G`).
- **Floating panels.** Left **Library** (scenes, characters, objects; search; `+` actions) and right **Inspector** float over the canvas with 8 px margins, 12 px radius, translucent panel background with backdrop blur, 1 px hairline border, soft shadow. Each panel: drag its inner edge to resize (Library 220–420 px, Inspector 280–480 px), collapse to a 40 px rail with a button or `[` / `]`, and `⌘.` / `Ctrl+.` hides all UI chrome (canvas only). Widths and collapsed state persist in `localStorage` (`zee.layout.v1`) — UI preferences, not asset state.
- **Top bar.** Slim (40 px), floating, centered tab pills (Home pinned), right side: Undo/Redo icons, **Render** (secondary) and **Export** (primary) buttons.
- **Bottom toolbar.** Floating pill centered at the bottom: Select/Move/Rotate/Scale (scene tabs), View menu (Front/Back/Left/Right/Top/Bottom/Iso + Perspective/Orthographic + Grid + Background), Frame selection (`F`), Play/Pause when there is motion. The FPS badge becomes a small, low-contrast chip at the bottom-left that expands on hover.
- **Inspector by intent (progressive disclosure).** First level, as large visual cards and few controls:
  - **Look**: style cards with a live mini preview sphere per preset (Source, PBR, Toon, Clay, Glass, Matcap, Pixel) + one **Color** swatch (and **Secondary color** when the preset has one).
  - **Light** (scenes; objects use a default studio): mood cards (Studio, Softbox, Rim, Flat, Dramatic, Outdoor) + Environment chips (Studio, Sky, None) + Background chips (Color, Transparent, Environment).
  - **Motion**: cards None, Spin, Float, Bounce, Sway, Pulse, plus Idle/Walk/Run/Jump/Wave/Dance for characters; one **Speed** slider.
  - **Character** (characters only): style cards + Height, Build, Presentation sliders + skin/outfit swatches + Randomize.
  - **Advanced** (collapsed by default, one disclosure per group): Transform, Material parameters, Node graph, Deformers, Camera, Post effects, Timeline settings, Object info. These reuse today's sections restyled with the new primitives.
- **Timeline.** A slim floating bar above the bottom toolbar (play, time, scrubber, keys) that appears only when the scene has tracks or the user opens it; expands to the full track view on demand.
- **Home.** A gallery: large cards with thumbnails, kind filter chips (All, Scenes, Objects, Characters), search, "New" menu (Scene, Object primitive, Character).
- **Visual system.** Inter (variable, system fallback), 13 px base, generous spacing (8-pt grid), radii 6/8/12, two themes via tokens (dark default; light ready), accent `#4f7cff`, focus rings, motion 120–180 ms ease-out, every control with hover/focus/active/disabled/error states, Apple HIG for anything not covered.

## Global constraints
- All earlier constraints. Keep existing `data-testid`s working where the element still exists; when an element moves behind "Advanced", the e2e helper opens the disclosure. No behavior regressions in file write-back, history, disk-wins.
- New engine feature (Task 6.2) is additive to schema v3 (no version bump).

## Waves
| Wave | Tasks |
|---|---|
| A | 6.1 design system primitives + tokens · 6.2 motion presets (engine) |
| B | 6.3 shell: floating resizable/collapsible panels, top bar, bottom toolbar, canvas background, Home gallery |
| C | 6.4 inspector by intent (Look/Light/Motion/Character + Advanced) · 6.5 timeline bar restyle |
| D | 6.6 e2e update + visual review |

### Task 6.1: Design system primitives
Files: `packages/app/src/ui/*` (new): `tokens.css` (imported by `styles.css`), `Panel`, `PanelSection` (collapsible with remembered state), `Button` (primary/secondary/ghost/icon), `IconButton` with tooltip, `Segmented`, `Chip`/`ChipGroup`, `Card`/`CardGrid` (selectable visual cards with preview slot), `Slider` (track + inline editable value, scrub, Shift/Alt modifiers), `ColorSwatch` (swatch + popover with hex input and native picker), `Menu` (Base UI Menu), `Tooltip`, `Disclosure`, `Kbd`, `Toast`; an `icons.tsx` set (inline SVG, 16 px, 1.5 px stroke) for every action used in the app. A `/__zee-ui` dev-only route (`?ui=gallery`) renders every primitive in every state for visual review. Tests: component tests for keyboard/a11y behavior of Slider, Segmented, Card selection, Disclosure, ColorSwatch.

### Task 6.2: Motion presets (engine)
Files: `packages/engine/src/rig/motions.ts` (Node-safe), schema `AnimationSpec.source` gains `{ kind: 'motion'; motion: 'spin' | 'float' | 'bounce' | 'sway' | 'pulse' }` (zod + docs regen + skill `zee-animate` update), `stage/rigLoader.ts`/`Stage.ts` play motion clips on the object root (works for any object, rigged or not; deterministic via `setAnimationTime`), tests. Clips: spin 360° about Y in 4 s; float ±0.08 m Y sine 3 s; bounce squash-and-stretch hop 1 s (y up 0.25 m, scale Y 0.85↔1.1, volume-preserving XZ); sway ±8° about Z 2.5 s; pulse uniform scale 1↔1.06 1.5 s. All seamless (first key = last key). In scenes, instance `animation` can reference motion animations of the object.

### Task 6.3: Shell and layout
Files: `App.tsx` (layout), `components/{Inventory→Library, TabStrip→TopBar, Drawer→Inspector shell, Viewport (chrome)}`, new `components/{BottomToolbar,ViewMenu,FpsChip,PanelResizer}.tsx`, `state/layout.ts` (persisted layout store), `home/*` (gallery restyle), `Stage` options for background gradient/contact shadow/grid toggle (`Stage.setViewOptions({ grid, background: 'gradient'|'color'|'transparent', contactShadow })` — small additive engine change; renders still exclude grid; gradient is a TSL background node). Keyboard: `[` `]` `⌘.` `G` `F`. Tests: layout store (clamping, persistence), resizer keyboard support (arrow keys resize), hide-all toggle.

### Task 6.4: Inspector by intent
Files: `components/inspector/{LookSection,LightSection,MotionSection,CharacterSection,AdvancedSection}.tsx`, material preview thumbnails (`components/inspector/PresetPreview.tsx`: one shared offscreen Stage renders a 96 px sphere per preset with the object's current color, cached in memory), App wiring for objects and scenes (scenes: Look applies to the selected instance's material override; Light/Environment for the scene; Motion for the selected instance), existing sections moved under Advanced and restyled. Tests: component tests for each new section (card selection writes the right file change; Advanced collapsed by default; existing test ids reachable).

### Task 6.5: Timeline bar restyle
Files: `scene/TimelinePanel.tsx`, `scene/timeline/*`: compact floating bar (play, time, scrubber with key ticks, Key button with a menu, expand) and expanded track view in the same restyled language; appears automatically when tracks exist. Tests updated.

### Task 6.6: e2e update and visual review
Update e2e helpers (open Advanced disclosures, new menu locations), keep all 39 specs green; add `ui-layout.spec.ts` (resize persists across reload, collapse/expand, `⌘.` hides UI, inspector cards change the file). Capture screenshots of Home, object, scene and character at 1440×900 and 1280×800 into `docs/media/ui/` for the README.
