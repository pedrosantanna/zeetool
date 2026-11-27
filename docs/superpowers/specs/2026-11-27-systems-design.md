# Zee Tool: 3D design systems, design document

Status: approved direction (roadmap of 2026-11-27). Date: 2026-11-27.
Extends `2026-11-24-zee-tool-design.md` from Phase 8 on. Each phase gets its own plan in `docs/superpowers/plans/`.

## 1. Intent

Zee Tool becomes the place where a team builds and maintains a **3D design system** in its repository: an illustration system or art-direction guidelines, with shared looks and character styles, possibly several per repository. The target is images like the maintainer's thirteen references: stylized characters with their own body, face and motion rules, under illustrative or physical shaders that apply to any object.

Today library groups are hard-coded by mesh kind, every file copies its own `look`, a style shades a whole object with one material (the references mix clay, flock and knit on one figure), rigs cannot be seen or posed, modelling stops at simple booleans over a weak mannequin, and the UI imitates Toolcraft instead of using it.

## 2. Goals, non-goals, anti-goals

**Goals**

- A system is a folder of files (palette, cameras, guidelines, references, looks, character styles). Assets reference them and store only differences.
- Editing a shared look updates every asset using it: viewport, `zee-tool render`, thumbnails.
- Looks cover the six reference families, with per-part surfaces.
- A figure builder generates rigged, posable characters from style axes.
- The UI is a Toolcraft fork acting as a view over the files.

**Non-goals**

- Tags, catalogues or inheritance chains.
- Copying the reference artworks. Repository examples are original characters in the same families.
- Fibre-accurate knit or straw close-ups.
- Blender in the pipeline. Generative 3D is an optional adapter, never embedded.

**Anti-goals**

- A system only the UI can read or edit.
- A look resolved in memory that differs from what the files say.
- Fixed categories in the app. "Character" and "scene" are harness concepts defined by schemas and skills, and the app shows documents.

## 3. Conceptual model

| Concept | What it is | On disk |
|---|---|---|
| Project | The repository Zee Tool is installed in | `zee/`, `zee.config.ts` |
| System | A body of art direction. A project may have several | a folder with `system.json`, `guidelines.md`, `references/` |
| Look | Named appearance: stage (light, ground, background, post), per-part surfaces, line, palette | `<system>/looks/<id>.look.json` |
| Character style | Recipe for body, face and motion, with the allowed ranges | `<system>/cast/<id>.cast.json` |
| Asset | Object, character or scene. References a look and a style and stores only the differences | `*.object.json`, `*.scene.json` |
| Pose | Named posture of a character, reusable | inside the style or the asset |
| Group | User-defined organisation | folders inside the system |
| Render | Output of an asset with everything resolved | `renders/`, `exports/` |

`zee/system.json` makes the workspace the default system. Other systems are subfolders with their own `system.json`, and an asset belongs to its nearest ancestor system. File references stay relative to their file, and protocol paths stay relative to `zee/`. Ids are unique across the project because output file names derive from them. Skills read `guidelines.md` and `references/` before modelling.

## 4. What the references ask for

| Family | Character | Surface and line | Camera and composition |
|---|---|---|---|
| Flat vector, thin outline | long limbs, big torso, simple hands, minimal or no face, varied skin tones | flat colour, uniform thin line, patterns (stars, flowers, stripes), ellipse ground shadow | isometric or low angle, frames the figure steps out of |
| Outline with selective fill | small head, long legs, big shoes, dot eyes | parts as line only, flat or black; pattern as texture; open lines | frontal orthographic, confetti, figure breaking the frame |
| Thick exaggerated stroke | tiny head, huge legs, feet and hands, extreme stride | heavy line, black block shadow, stripes that follow volume | side view, pose frozen at the peak |
| Geometric with grain | faceted or tiny head, cylinder and cone limbs | soft gradient with airbrush stipple, short palette | low camera, wide lens, gradient sky |
| Mixed materials | blocky, faceted or tubular forms; nose, moustache and glasses as 3D pieces | smooth clay, flock, knit, tile mosaic, straw, glossy plastic, glass, glowing neon | portrait with blurred background, hard sun or black |
| Clay puppet | tall head, big nose, bead eyes, wool hair | clay, knit, corduroy, fabric | miniature studio, soft light, shallow focus |

A helmet head sheet adds **modular variants** of one head (expressions, hair, accessories).

**Creative space of a character style** (a style fixes some axes and ranges the rest):

- Proportions: height in heads (2 to over 9), length and thickness per limb, hand and foot scale, torso shape, neck.
- Shape language: rounded, tubular, faceted, blocky, flat cut-out, sculpted.
- Face: none, minimal marks, glasses only, cartoon eyes or 3D features, as decals or modelled, with expressions.
- Hair and headwear: solid masses, buns, wool; swappable hats, helmets, glasses.
- Clothing: volumes with patterns that follow the form.
- Motion: key poses (walk, run, sit, type, hold) and manner (exaggeration, stepped timing, overshoot, spring).
- Palette: few colours plus skin tones.

## 5. Decisions

**[M]** maintainer's; **[Z]** proposed by us and approved.

- **[M]** Delete the current examples now. Later, build eight example illustrations like the ones most used in websites and apps.
- **[M]** Modelling is a native JS core with AI generation as an optional backend.
- **[M]** MakeHuman and Quaternius (CC0) bases, download authorised.
- **[M]** The UI is a fork of the Toolcraft runtime.
- **[Z]** A stylized figure builder is the main character base, because every reference relies on exaggerated proportion and geometric form. MakeHuman and Quaternius follow, for realistic and game characters.
- **[Z]** A look is a stage plus one surface per part kind (skin, hair, clothing, footwear, accessory, object), valid for any object. The twenty current styles become ready-made combinations.
- **[Z]** The Toolcraft shell as it is: a full-screen canvas with docking floating panels.
- **[Z]** "Look" names the shared appearance (`look.use`), since "style" is the catalogue technique. Character styles are `*.cast.json`.
- **[Z]** Groups are folders. Inheritance is one level: an asset uses one look or character style and stores only its differences.
- **[Z]** The agent creates, the person adjusts.
- **[Z]** Inspiration, not copying. The thirteen images are kept for comparison once their licence is checked, possibly outside git.

## 6. Phases

**8A: cleanup and the system model** (plan: `2026-11-27-phase-8a-systems.md`). No new UI. Examples move into fixtures; one Node-only index walks the workspace and reports systems and looks; `system.json`, `*.look.json` and `{ use, …overrides }` arrive with object v4 and scene v2; the CLI checks duplicate ids and missing looks; the Stage draws the skeleton.

**8B: UI as a Toolcraft fork.** A spike in a new package proves the document bridge (external persistence, a history port over `state/history.ts`, the `/__zee/*` plugin, a full-screen 3D canvas). Then prune the gate tooling and build schema-generated panels: a library tree of systems and folders, document tabs, Model, Visual and Export controls, per-field look overrides with "back to look" and "apply to look", and a bone tree. The old app goes once the ported e2e suite passes.

**9: modelling core.** `manifold-3d` booleans, SDF with smooth union, loft, subdivision, faceting, simplification. `zee-tool inspect` builds critique sheets beside the reference. `zee-mesh` is rewritten, and `zee-tool generate` adapts an optional generative backend.

**10: looks 2.** Stage and surface split, with `surfaces` per part from `userData.part`. A graphic family (flat colour, constant-width line, per-part fill/line/black modes, block and ellipse shadows, airbrush grain), procedural patterns, new physical surfaces, decals, system cameras, and an audit of the twenty styles against the six families.

**11: characters.** Research, then the figure builder (VRM bones, identity rest, profiled segments, automatic weights, tagged parts), modular libraries, `*.cast.json` with ranges and "randomize", poses with two-bone IK and look-at, motion modifiers, the creator panel, the Quaternius and MakeHuman bases, and a new `zee-character`.

**Example systems.** "Illustration for web and apps": eight illustrations (empty state, 404, success, welcome, no results, security, payment, notifications) in a flat vector look and an outline-with-selective-fill look. "Characters in materials": three figures in the grain, mixed-materials and clay-puppet families.

**Order:** Phase 7 closure; 8A with the 8B spike; 8B with 9 and 10; 11; example systems.

## 7. Risks

- **Scope.** The largest plan so far, so each step ends testable and the examples come last.
- **Fidelity.** Knit and straw up close stay approximate.
- **Surface mixing** stays within one family (physical or graphic) at first.
- **Fork size** (about 116k lines). The 8B spike decides before anything is ported.
- **Toolcraft dynamic schema.** If per-document schemas are too costly, the look panel becomes our own control.
- **`manifold-3d` wasm** across Node, dev, build, eject and `pack:check`.
- **Automatic weights** in extreme poses.
- **WebGPU** is unverified until the Phase 7 closure.
