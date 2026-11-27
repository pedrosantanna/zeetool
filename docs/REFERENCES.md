# References and credits

Every external project, library, dataset or asset that Zee Tool builds on, studies or redistributes is listed here. Adding a dependency or a base asset without an entry in this file is a review blocker.

Conventions:

- **Use** says how Zee Tool relates to the item: `dependency` (shipped in a package), `asset` (redistributed under `assets/base/`), `reference` (studied for design, not shipped), `candidate` (under evaluation).
- **Verified** is `yes` when a maintainer has read the license and the claims directly at the source. Items marked `no` were found through aggregators or forums during the initial research (2026-11-24) and must be checked before they move to `dependency` or `asset`.
- Redistributed assets must be CC0, CC-BY, MIT or an equivalent permissive license. Non-commercial or share-alike licenses are not accepted for anything under `assets/`.

## Agent toolkits and MCP servers

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| Toolcraft (Pixel Point) | https://github.com/pixel-point/toolcraft · https://toolcraft.sh | MIT | forked runtime (`@pixel-point/toolcraft` starter 0.0.26, vendored and pruned in `packages/app-toolcraft`; every edit is recorded in `packages/app-toolcraft/FORK.md`) | yes | Replaces the own shell of the first version. Spikes: `docs/superpowers/spikes/2026-11-24-toolcraft-fit.md`, `docs/superpowers/spikes/2026-11-27-toolcraft-fork.md`. |
| Blender MCP (ahujasid) | https://github.com/ahujasid/blender-mcp | MIT | reference | no (repo may have been renamed to `mcp-for-blender`) | Most adopted 3D MCP. Model for how to expose a 3D app to agents. |
| three-live (Google) | https://github.com/google/three-live | Apache-2.0 | candidate | yes | Compiles Three.js scripts to GLB/USDZ in a sandbox, headless contact sheets, MCP server. Beta. Limits: 64 joints, TSL node count. |
| threejs-devtools-mcp | https://github.com/dmitriygolub/threejs-devtools-mcp | MIT | reference / candidate | yes | Live inspection and editing of a running Three.js scene over WebSocket. Model for an optional Zee Tool MCP. |
| Tripo MCP | https://github.com/VAST-AI-Research/tripo-mcp | unknown | reference | no | Hosted AI mesh generation. Not a core dependency. |
| Meshy MCP | https://github.com/meshy-dev/meshy-mcp-server | unknown | reference | no | Same category as Tripo. |

## Agent skills for Three.js

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| threejs-skills (cloudai-x) | https://github.com/cloudai-x/threejs-skills | MIT | reference (base for Zee Tool skills) | yes | 13 skills covering geometry, materials, skeletal animation, TSL, postprocessing, asset pipeline with glTF-Transform. |
| Three.js Claude Skill Package (OpenAEC) | https://github.com/OpenAEC-Foundation/Three.js-Claude-Skill-Package | MIT | reference | yes | 24 rule-style skills (ALWAYS/NEVER). |
| threejs-skill-plugin (kndoshn) | https://github.com/kndoshn/threejs-skill-plugin | unknown | reference | no | |
| claudekit-skills threejs (mrgoonie) | https://claude-plugins.dev/skills/@mrgoonie/claudekit-skills/threejs | unknown | reference | no | |
| webgpu-threejs-tsl skill | https://www.npmjs.com/package/claude-code-skills | unknown | reference | no | TSL / node materials guide for agents. |
| three.js LLM docs | https://threejs.org/docs/llms-full.txt | MIT | reference | yes | Official full-text docs for LLMs, includes TSL. Primary source for writing our own skills. |

## Three.js libraries

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| three.js | https://github.com/mrdoob/three.js | MIT | dependency | yes | WebGPURenderer with WebGL2 fallback, TSL node materials, GLTFExporter, USDZExporter, OBJ/STL/PLY exporters, SkeletonUtils, CCDIKSolver. |
| TSL (Three.js Shading Language) | https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language | MIT | dependency | yes | Shader graph in JS, compiles to WGSL and GLSL. `ShaderMaterial` and `onBeforeCompile` do not work on WebGPURenderer. |
| three-mesh-bvh | https://github.com/gkjohnson/three-mesh-bvh | MIT | dependency (0.9.18, peer of three-bvh-csg) | yes | Fast raycasting and spatial queries; foundation for CSG. |
| three-bvh-csg | https://github.com/gkjohnson/three-bvh-csg | MIT | dependency (0.0.19, imported as `three-bvh-csg/src/index.js` because the package has no exports map and its CJS build loads a second copy of three) | yes | Boolean operations for procedural meshes. Results may contain T-junctions, so watertightness is not asserted on CSG output. |
| Manifold | https://github.com/elalish/manifold | Apache-2.0 | candidate | no | Robust CSG with WASM build; fallback when three-bvh-csg output is not watertight. |
| three-vrm (pixiv) | https://github.com/pixiv/three-vrm | MIT | dependency | yes | Standardized humanoid bone map, expressions, spring bones. Our humanoid contract for retargeting. |
| glTF-Transform | https://github.com/donmccurdy/glTF-Transform | MIT | dependency | yes | Export post-processing: prune, dedup, weld, quantize, resample, Draco, meshopt, KTX2. |
| three-ik / ik-threejs | https://www.npmjs.com/package/three-ik · https://github.com/upf-gti/ik-threejs | MIT | candidate | no | FABRIK/CCD IK with constraints. Maintenance status unclear. |
| THREE-CustomShaderMaterial | https://github.com/FarazzShaikh/THREE-CustomShaderMaterial | MIT | reference | yes | WebGL-only GLSL injection. Not used: TSL is the shader path. |
| pmndrs/postprocessing | https://github.com/pmndrs/postprocessing | zlib | reference | yes | WebGL-only. Postprocessing goes through three.js node-based RenderPipeline instead. |

## Base assets

| Asset | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| Quaternius Universal Base Characters | https://quaternius.com/packs/universalbasecharacters.html | CC0 | asset | yes (license) | Rigged humanoids on the Quaternius universal rig. Character count differs between itch.io and site; check download. |
| Quaternius Universal Animation Library | https://quaternius.com/packs/universalanimationlibrary.html | CC0 | asset | yes (license) | 120+ clips, with and without root motion, FBX/GLB. |
| Quaternius Universal Animation Library 2 | https://quaternius.com/packs/universalanimationlibrary2.html | CC0 (free tier) | asset | yes (license) | Free tier covers ~70% of clips; paid tier is not redistributable. |
| MakeHuman / MPFB2 base mesh (hm08) | https://static.makehumancommunity.org/about/license.html · https://github.com/makehumancommunity/mpfb2 | CC0 (assets); software is GPLv3 | asset | yes (license) | Parametric realistic human base. Only CC0 assets are redistributed; community packs vary (some CC-BY). |
| KayKit Adventurers / Skeletons | https://kaylousberg.itch.io/kaykit-adventurers | CC0 | asset | yes (license) | Stylized rigged characters, FBX/glTF/OBJ/DAE. Author asks not to resell intact copies. |
| KayKit Character Animations | https://kaylousberg.itch.io/kaykit-character-animations | CC0 | asset | yes (license) | Idle, Walk, Run, Jump, Defeat, Cheer, Wave on the KayKit rig. |
| Kenney Animated Characters 3 | https://kenney.nl/assets/animated-characters-3 | CC0 | candidate | no (file formats not confirmed) | Low-poly rigged characters. |
| VRoid sample models (selected) | https://vroid.com/en/studio/guidelines · https://opengameart.org/content/vroid-studio-cc0-models | CC0 for marked models only | candidate | no | Check per-model conditions of use. |
| Poly Haven | https://polyhaven.com · https://polyhaven.com/license | CC0 | asset | yes | HDRIs for studio lighting presets, PBR textures. Public API: https://api.polyhaven.com/api-docs/swagger.json |
| ambientCG | https://ambientcg.com · https://docs.ambientcg.com/license | CC0 | asset | yes | PBR textures, HDRIs, decals. |
| Zee Tool built-in matcaps (clay, studio, chrome) | packages/engine/assets/matcaps/ (generated by scripts/make-matcaps.mjs) | CC0 1.0 | asset | yes | Generated in-repo from analytic lighting; no third-party source. Referenced as `builtin:matcaps/<name>.png`. |
| OpenGameArt Assorted Matcaps | https://opengameart.org/content/assorted-matcaps | CC0 | asset | yes | 15 matcaps at 1K. |

### Explicitly excluded

| Asset | Reason |
|---|---|
| Mixamo (Adobe) | Redistributing FBX or animation files as standalone assets is not permitted. Official terms page not located; see https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775 |
| Ready Player Me | CC BY-NC-SA 4.0 for user avatars; commercial use only under developer terms. https://docs.readyplayer.me/ready-player-me/support/terms-of-use |
| Mozilla Hubs avatar pipelines | CC BY-SA 4.0 (share-alike). https://github.com/MozillaReality/hubs-avatar-pipelines |
| nidorx/matcaps | Copies of the Pixologic Matcap Library without a clear license. https://github.com/nidorx/matcaps |

## Export and media

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| GLTFExporter (three.js) | https://threejs.org/docs/pages/GLTFExporter.html | MIT | dependency | yes | Skins, morph targets, animations, KHR_materials_* extensions. |
| USDZExporter (three.js) | https://threejs.org/docs/pages/USDZExporter.html | MIT | dependency | yes | Static only: no skinning or animation. Targets AR Quick Look. |
| three-gltf-extensions (takahirox) | https://github.com/takahirox/three-gltf-extensions | MIT | candidate | yes | KHR_materials_variants and other extension plugins. |
| three-js-fbx-exporter | https://www.pkgstats.com/pkg:three-js-fbx-exporter | MIT | candidate | no | ASCII FBX, no bind poses or animation curves. |
| @comfyorg/fbx-exporter-three | https://www.pkgstats.com/pkg:@comfyorg/fbx-exporter-three | unknown | candidate | no | Binary FBX, claims skinning and animation. Test in Blender and Unity before trusting. |
| mediabunny | https://github.com/Vanilagy/mediabunny | MPL-2.0 | dependency | yes | 1.66.4. MP4 (H.264) / WebM (VP9) export from a canvas via WebCodecs: `Output`, `Mp4OutputFormat`, `WebMOutputFormat`, `BufferTarget`, `CanvasSource`, `canEncodeVideo`. Used unmodified (MPL-2.0 file-level copyleft applies only to changes to its own files). |
| CCapture.js v2 | https://github.com/spite/ccapture.js | MIT | candidate (video) | yes | Fixed-framerate capture, WebCodecs MP4/WebM, GIF via gifenc. |
| canvas-record | https://github.com/dmnsgn/canvas-record | MIT | candidate | no | Encoder abstraction (WebCodecs, mp4-wasm, ffmpeg.wasm, GIF). |
| gifenc | https://github.com/mattdesl/gifenc | MIT | dependency | yes | 1.0.3. Animated GIF export: `GIFEncoder`, `quantize`, `applyPalette`. No types shipped; local declaration in `packages/engine/src/render/gifenc.d.ts`. |
| gif.js | https://github.com/jnordberg/gif.js | MIT | reference | no | Classic worker-based encoder; low maintenance. |
| ffmpeg.wasm | https://github.com/ffmpegwasm/ffmpeg.wasm | LGPL/GPL | reference | yes | Widest codec coverage but 20 MB+ and slow; license requires care. Not a default. |
| headless-gl | https://github.com/stackgl/headless-gl | MIT | reference | yes | WebGL 1 conformant, WebGL2 untested. Unit tests only. |
| Playwright | https://playwright.dev | Apache-2.0 | dependency | yes | Headless rendering with Chromium + WebGL2 and visual regression tests. WebGPU in headless Chromium is still unreliable: https://discourse.threejs.org/t/what-is-the-current-state-of-headless-rendering-with-webgpu/82600 |

## Formats and interchange notes

| Topic | Source |
|---|---|
| glTF 4 weights per vertex, importers truncate extra sets | https://forums.unrealengine.com/t/interchange-gltf-importer-truncates-skeletal-mesh-bone-influences-to-4-per-vertex/2745391 · https://discourse.threejs.org/t/is-the-limit-of-4-skinning-weights-per-vertex-a-hard-limit-of-webgl/801 |
| USDZ from glTF loses animation tracks, vertex colors, UV1+ | https://help.sketchfab.com/en/articles/16152669-gltf-glb-and-usdz |
| Blender does not export UsdSkelAnim | https://projects.blender.org/blender/blender/issues/108325 |
| FBX SDK is proprietary and not redistributable | https://unity.com/legal/autodesk-fbx · https://en.wikipedia.org/wiki/FBX |
| ufbx (MIT/Unlicense, read-only FBX) | https://github.com/ufbx/ufbx |
| SkeletonUtils retarget issues and community fixes | https://discourse.threejs.org/t/fixing-skeletonutils-retarget-and-retargetclip-functions/65149 |
| USDZExporter multi-material limitation | https://discourse.threejs.org/t/usdzexporter-support-for-multiple-materials-on-single-xform/42392 |
| WebCodecs vs ffmpeg.wasm benchmark (Remotion) | https://github.com/remotion-dev/webcodecs-benchmark |

## Design references

| Reference | URL | Use |
|---|---|---|
| Apple Human Interface Guidelines | https://developer.apple.com/design/human-interface-guidelines | Fallback for every UI pattern Toolcraft does not cover. |
| Autodesk Maya (conceptual model) | https://www.autodesk.com/products/maya | Stage, scene vs object files, rigs, deformers. Zee Tool is a simplified reading of this model, nothing is copied. |
| Figma (interaction patterns) | https://www.figma.com | Right-hand properties drawer, tabs, left-hand layers/inventory. |
| Snuffle illustrations (the maintainer's own work) | not public | Ported with the maintainer's go-ahead (2026-11-24), shipped under the project's MIT license: the modelling kit (`packages/engine/src/model/kit.ts`), the illustration palette (`model/palette.ts`) and the code-modeled test fixture `packages/engine/test/fixtures/models/box.model.js` (the rest of the library was removed from the repository). |

## Tooling

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| Vite | https://github.com/vitejs/vite | MIT | dependency | yes | Dev server and bundler for `packages/app`. |
| React | https://github.com/facebook/react | MIT | dependency | yes | UI library for `packages/app` (React 19). Never imported from `packages/engine`. |
| Base UI | https://github.com/mui/base-ui | MIT | dependency | yes | Unstyled accessible components (`@base-ui/react`), used through Toolcraft. |
| Tailwind CSS | https://github.com/tailwindlabs/tailwindcss | MIT | dependency | yes | Styling for `packages/app` via `@tailwindcss/vite` (v4). |
| Vitest | https://github.com/vitest-dev/vitest | MIT | dependency | yes | Unit test runner, projects per package. |
| Playwright | https://github.com/microsoft/playwright | Apache-2.0 | dependency | yes | UI e2e, snapshots and headless Chromium rendering. |
| zod | https://github.com/colinhacks/zod | MIT | dependency | yes | Runtime validation for Object and Scene schemas. |
| chokidar | https://github.com/paulmillr/chokidar | MIT | dependency | yes | File watcher in the CLI for the workspace reload loop. |
| pngjs | https://github.com/pngjs/pngjs | MIT | dependency (dev, engine and app) | yes | PNG encode/decode for the matcap generator and render tests. |
| @gltf-transform/functions, @gltf-transform/extensions | https://github.com/donmccurdy/glTF-Transform | MIT | dependency (engine 4.5; extensions also in cli) | yes | Export optimization: prune, dedup, weld, quantize, meshopt; extension registry for reading optimized GLBs. |
| meshoptimizer | https://github.com/zeux/meshoptimizer | MIT | dependency (engine, cli) | yes | Meshopt compression and decoding for optimized GLB exports. |
| three.js PixelationPassNode, RetroPassNode | https://github.com/mrdoob/three.js/tree/dev/examples/jsm/tsl/display | MIT | adapted code | yes | Edge rule of the pixelation pass and the vertex-snap / affine-warp ideas of the retro pass, re-created on the styles' output-pixel grid (`styles/runtime/pixel/`, `runtime/retro.ts`). |
| three.js SkyMesh, WaterMesh | https://github.com/mrdoob/three.js/tree/dev/examples/jsm/objects | MIT | adapted code | yes | Sky model (`styles/runtime/ocean/sky.ts`) and water shading (`runtime/ocean.ts`); waves are procedural and driven by the stage time, no normal-map texture. |
| OKLab | https://bottosson.github.io/posts/oklab/ | public domain | reference | yes | Colour-space constants used for ink and palette matching in the print styles. |
| Real-time hatching (Praun et al., 2001) | https://hhoppe.com/hatching.pdf | paper | reference | yes | Tonal-art-map idea behind the `hatch` style; concept only, no code. |
| threejsdemos.com (toon, subsurface, hologram) | https://threejsdemos.com/demos/shaders/toon | all rights reserved | reference | yes | Visual targets only for the `toon`, `subsurface` and `hologram` styles; no code copied. |

## Dependencies gained with the Toolcraft runtime fork

| Project | URL | License | Use | Verified | Notes |
|---|---|---|---|---|---|
| dnd kit (`@dnd-kit/core` 6.3.1, `sortable` 10.0.0, `utilities` 3.2.2) | https://github.com/clauderic/dnd-kit | MIT | dependency (app) | yes | Drag and reorder in runtime panels. |
| Motion (`motion` 11.18.2) | https://github.com/motiondivision/motion | MIT | dependency (app) | yes | Panel snap and transitions. Brings `framer-motion`, `motion-dom`, `motion-utils` and `@emotion/is-prop-valid` (MIT). |
| Inter variable font (`@fontsource-variable/inter` 5.3.0) | https://github.com/fontsource/font-files | OFL-1.1 | font dependency (app) | yes | Installed from npm, not redistributed under `assets/`. |
| Phosphor Icons (`@phosphor-icons/react` 2.1.10) | https://github.com/phosphor-icons/react | MIT | dependency (app) | yes | Runtime icons. |
| Lucide (`lucide-react` 0.511.0) | https://github.com/lucide-icons/lucide | ISC | dependency (app) | yes | Runtime icons. |
| class-variance-authority 0.7.1 | https://github.com/joe-bell/cva | Apache-2.0 | dependency (app) | yes | Component variants. |
| clsx 2.1.1, tailwind-merge 3.7.1 | https://github.com/lukeed/clsx · https://github.com/dcastil/tailwind-merge | MIT | dependency (app) | yes | Class name helpers. |
| react-resizable-panels 4.24.1 | https://github.com/bvaughn/react-resizable-panels | MIT | dependency (app) | yes | Resizable regions in the UI kit. |
| Sonner 2.0.8 | https://github.com/emilkowalski/sonner | MIT | dependency (app) | yes | Toasts. |
| tw-animate-css 1.4.0 | https://github.com/Wombosvideo/tw-animate-css | MIT | dev dependency (app) | yes | CSS animation utilities. |
