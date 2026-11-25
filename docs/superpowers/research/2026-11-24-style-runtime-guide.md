# Style runtime guide (phase 7)

For the agents building styles in tasks 7.2–7.6 and 7.9. A style is a material, a light rig, a ground, a background, a post stage and optional extras, applied by the Stage to whatever it shows (one object or every instance of a scene). Task 7.1 built the plumbing; you write two files per style and touch nothing else:

- `packages/engine/src/styles/catalog/<id>.ts`: Node-safe data (no `three/webgpu`, no DOM). The schema, CLI, docs and UI read it.
- `packages/engine/src/styles/runtime/<id>.ts`: the browser runtime. It ends with `registerStyle('<id>', factory)`. `styles/runtime/index.ts` already imports every id's file; until your file registers, the Stage shows `source` and puts `Style "<id>" has no runtime yet; showing "source"` in the material report.
- Tests next to the others in `packages/engine/test/` (Node, no GPU) and, for GPU checks, the probe pattern of `packages/app/e2e/styles.spec.ts`.

`illustration`, `source` and `felt` (the old plush shading, until 7.6) are the reference implementations: `styles/catalog/illustration.ts` and `styles/runtime/illustration.ts`.

## Interfaces

Catalog (`styles/params.ts`, `styles/catalog.ts`, exported from `@zee-tool/engine`):

```ts
interface StyleDef {
  id: StyleId; label: string; description: string      // one line for the card
  params: readonly StyleParamDef[]                       // EVERY adjustable parameter
  defaults: { background: LookBackground | 'auto'; light: LookLight; shadow: StyleShadow; outline: LookOutline }
  lights?: readonly StyleLightSpec[]                     // the rig; each light's params live in `params`
}
interface StyleParamDef {
  group: 'material' | 'shadow' | 'background' | 'outline' | `light:${id}` | `post:${passId}`
  key: string; label: string; type: 'number' | 'color' | 'boolean' | 'select'; default: ParamValue
  primary?: true; unit?: string; min?; max?; step?; integer?; options?; description?
}
```

Values live in `look.params` keyed `<group>.<key>` (`material.shade`, `light:key.azimuth`, `post:grain.amount`). Files store only values that differ from the defaults (`compactLook` runs in the serializers). Constructors: `numParam`, `colorParam`, `boolParam`, `selectParam`, and the group generators `lightParams(spec, primary)`, `shadowParams({type, strength}, types)`, `backgroundParams({color, dark, kind?, color2?, angle?}, kinds)`, `outlineParams(outline)`.

Runtime (`styles/runtime/types.ts`, exported from `@zee-tool/engine/stage`):

```ts
type StyleFactory = (ctx: StyleContext) => StyleRuntime
interface StyleContext {
  id; def; params            // resolved values of every parameter
  look; env                  // env.effective: background/light/outline/shadow in effect; env.background: colours with 'auto' resolved
  uniforms: LookUniforms     // shared: lightDir (key, world), hue, dark (linear), pixelScale, px0/pxK/ortho
  frame: StyleFrameUniforms  // shared per frame: resolution, pixelScale, dpr, supersample, transparent, time, near, far, ortho
  quality: 'low' | 'normal' | 'high'; backend: 'webgpu' | 'webgl2'
  invalidatePost(); invalidateMaterials(); warn(message)
}
interface StyleRuntime {
  materialFor(source: StyleSource): Material | null   // null keeps the authored material
  lights: Object3D[]; keepSceneLights?: boolean
  ground?: Object3D; backgroundNode?: Node; extras?: Object3D[]
  environment?(): Texture | null | undefined   // undefined: keep the scene IBL; null: off; texture: replace
  post?(input: PostInput): Node                        // linear vec4, replaces the scene colour
  update(params, look, env): void                      // every change; no rebuild when uniforms can do it
  setTime(t): void; setQuality(q): void
  attach?(content: StyleContent): void                 // content changed: fit lights, ground, build shells
  frame?(frame: StyleFrame): void                      // before every draw (viewport and each export frame)
  dispose(): void
}
```

`StyleSource` is one material slot of one mesh: `color` (linear copy), `map`, `vertexColors`, `opacity`, `transparent`, `alphaTest`, `side`, `skinned`, `morphs`, `slot`, `material`, `mesh`. Code-modeled objects give every part its own material colour; characters have one mesh with two slots (skin, outfit); GLBs bring maps.

Shared helpers (`styles/runtime/shared/`):

| File | What |
|---|---|
| `uniforms.ts` | `StyleUniforms(def.params, values)`: one uniform per parameter (`float(id)`, `color(id)`, `write(values)`). |
| `material.ts` | `sourceColorNode(src)` (colour × map × vertex colours), `sourceAlphaNode`, `StyleMaterialCache` (one material per colour/map/side, disposed by `clear()`; the source's side, transparency, opacity, alpha test and depth write fill whatever your `build` left at the material default, so a `side`, `transparent` or `depthWrite` you set in `build` wins), `styleSource`. |
| `softLight.ts` | `StyleLightRig(def.lights, values, quality, { shadowScale = 1.6, shadowFarScale = 1 })` (shadow camera half extent in content radii and far-plane multiplier; lowpoly passes 2.56 / 1.3 for long hard shadows): directional, spot, soft key (shadow blur by softness), hemisphere, ambient; `fit(content)`, `frame(f)` (follow camera), `update`, `setQuality` (shadow map 512/1024/2048). |
| `groundShadow.ts` | `GroundShadow`: `flat` (projected, follows the animated pose), `soft` (shadow catcher of the shadow maps), `contact`, `none`. `setOpacityNode(node)` multiplies the catcher alpha (grain uses it for its distance fade); in `soft` mode the catcher also fades out toward the edge (and near/far planes) of the shadow frustum, or the spot cone, of the shadow-casting lights it finds in the scene (or `setShadowLights([...])` for lights under a group, like `KeyShadowLight`), so no band shows. |
| `background.ts` | `StyleBackground`: solid, linear, radial, sky; switching kind or colour is a uniform write. |
| `noise.ts` | `hash12`, `hash13`, `valueNoise2`, `fbm2`, `bayer4`, `grainNoise`, `band`, `wobble` (TSL, deterministic). |
| `outline.ts` | `outlineSettingsOf(effective)` and the outline building blocks for styles that draw their own lines in `post`. |
| `tones.ts` | `applyBackgroundGroundTones(ground, env, {shade, tint, ks})`: illustration-style shadow tones from the background. |

## Minimal complete style

Catalog, `styles/catalog/toon.ts` (this example was rendered on the walking character during 7.1):

```ts
import { backgroundParams, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'

const LIGHTS: StyleLightSpec[] = [
  { id: 'key', label: 'Key', kind: 'soft', color: '#fff4e0', intensity: 3, azimuth: -35, elevation: 50, softness: 0.4, shadow: true },
  { id: 'fill', label: 'Fill', kind: 'hemisphere', color: '#dfe8ff', intensity: 0.8, groundColor: '#6b5a4a' },
]

export const toonStyle: StyleDef = {
  id: 'toon',
  label: 'Toon',
  description: 'Banded cel shading with a hard highlight and a rim.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#e9e4f5', dark: '#2a2540' },
    light: { azimuth: -35, elevation: 50, followCamera: false },
    shadow: 'soft',
    outline: { enabled: true, width: 1.5, crease: 40, color: '#1a1714' },
  },
  params: [
    numParam('material', 'bands', 'Bands', 3, 2, 5, 1, { integer: true, primary: true }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...lightParams(LIGHTS[1]!),
    ...shadowParams({ type: 'soft', strength: 0.35 }, ['soft', 'contact', 'none']),
    ...backgroundParams({ kind: 'linear', color: '#e9e4f5', color2: '#c9bfe6', dark: '#2a2540' }, ['solid', 'linear', 'radial']),
    ...outlineParams({ enabled: true, width: 1.5, crease: 40, color: '#1a1714' }, ['on']),
    numParam('post:grain', 'amount', 'Grain', 0.06, 0, 0.3, 0.01),
  ],
}
```

Runtime, `styles/runtime/toon.ts`:

```ts
import { float, floor, screenCoordinate, vec4 } from 'three/tsl'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { registerStyle } from './registry.js'
import { GroundShadow } from './shared/groundShadow.js'
import { sourceColorNode, StyleMaterialCache } from './shared/material.js'
import { StyleBackground } from './shared/background.js'
import { StyleLightRig } from './shared/softLight.js'
import { grainNoise } from './shared/noise.js'
import { StyleUniforms } from './shared/uniforms.js'
import type { StyleFactory } from './types.js'

export const createToonStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const ground = new GroundShadow()
  const background = new StyleBackground()
  const materials = new StyleMaterialCache((src) => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
    m.colorNode = sourceColorNode(src) // keeps the map and vertex colours
    return m
  })
  const apply = (params = ctx.params, env = ctx.env) => {
    u.write(params)
    rig.update(params)
    background.update(params)
    ground.setMode(env.effective.shadow)
    ground.setTones([0, 0, 0], [0.05, 0.04, 0.1], env.effective.shadowStrength)
  }
  apply()
  return {
    materialFor: (src) => materials.get(src),
    lights: rig.objects,
    ground: ground.object,
    backgroundNode: background.node,
    post: ({ color, frame }) => {
      // Grain in output pixels: the same grain size in the viewport and in a supersampled render.
      const seed = floor(frame.time.mul(24))
      const g = grainNoise(floor(screenCoordinate.xy.div(frame.pixelScale)), seed).mul(u.float('post:grain.amount'))
      return vec4(color.rgb.add(g.mul(float(1).sub(frame.transparent))), color.a)
    },
    update: (params, _look, env) => apply(params, env),
    setTime: () => {},
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      ground.setContent(content)
    },
    frame: (f) => {
      rig.frame(f)
      ground.setLight(f.keyDirection)
      ground.update()
    },
    dispose: () => {
      materials.clear()
      rig.dispose()
      ground.dispose()
    },
  }
}

registerStyle('toon', createToonStyle)
```

## How the pieces work

**Parameters.** `ctx.params` and every `update(params)` carry one value per parameter of your catalog. Resolution order: `look.params[id]` (checked and clamped) → the legacy look field when it differs from the generic default (`look.light` drives `light:key.*`, `look.outline` the `outline.*` group, `look.shadow` → `shadow.type`, an explicit `look.background` → `background.color/dark`) → your default. Give the key light the id `key` so the legacy field and the Stage's key direction line up. Feed values into uniforms (`StyleUniforms`) and rebuild nothing in `update`; if a change is structural (a pass switched on or off), keep the pass in the graph and gate it with a uniform, or call `ctx.invalidatePost()` / `ctx.invalidateMaterials()`.

**What the Stage does for every style.** From `env.effective` it writes the shared look uniforms (`lightDir` follows `light:key.*` and the camera when `follow` is on; `hue` and `dark` from the background), draws the look outline after your post stage (`outline.*`: keep those parameters in your catalog to expose it; turn `outline.on` off by default if you draw your own lines), uses the effective background colour as the clear colour, and frames the object with the flat shadow when `shadow.type` is `flat`. Everything else is yours.

**Materials.** `materialFor` runs for meshes that show their own materials (`materials: []`); explicit material specs win. Return shared materials from `StyleMaterialCache`; the binder restores the authored materials when the style goes away, and your `dispose` frees yours (never dispose `src.material` or `src.map`). Use node materials only (no `ShaderMaterial`, no `onBeforeCompile`). Skinning and morph targets are automatic on node materials: no flag to set.

**Lights.** A non-empty `lights` hides the stage's default lights and the scene's lighting rig (set `keepSceneLights` to keep them). The renderer's shadow map turns on when one of your lights casts. Content meshes cast and receive shadows while a style is applied.

**Environment.** The scene's image-based lighting stays on by default. Return `null` from `environment()` when your rig is the only light (the soft styles do), or a texture to replace it; the Stage applies it to `scene.environment` while the style is active and restores the scene's own environment on a style switch, on removal and on dispose. Do not override `setupEnvironment` on a material.

**Ground.** `GroundShadow.setContent(content)` in `attach`, `setLight(f.keyDirection)` + `update()` in `frame`. `flat` re-projects from the current pose each frame, so animated characters keep a correct shadow; `soft` needs a shadow-casting light of yours.

**Background.** Set `backgroundNode` (e.g. `StyleBackground.node`); the binding drops it for transparent frames, so transparent PNG/WebM stay clean. A runtime without one keeps the stage/scene background (and the look background colour).

**Post.** `post(input)` receives the scene colour (linear, before the output transform), depth, and lazily the id/normal pass (`input.ids`: rgb view normal, a outline id; touching it costs one extra pass, shared with the outline). `input.camera` is the frame camera (the pipeline rebuilds the style post when it changes; give it to `ao(...)` instead of reading `scenePass.camera`). For depth of field use `postDof(input, focus, range, amount)` from `shared/dof.ts` (three's DOF addon sized from the drawing buffer: the addon alone is 1×1 on the first frame of a one-shot render). `input.frame.pixelScale` is device px per output px (viewport: DPR; renders: supersample), so a pixel grid of N output px is `N × pixelScale` device px in both: low-res styles stay the same in the viewport and a 4× render. The graph is built once per runtime; parameters are uniforms.

**Extras.** Objects in `extras` go in the scene; objects that must follow a mesh (fur shells on a skinned character) are added under that mesh in `attach` as `SkinnedMesh`es bound to the same skeleton (see `assign` in `stage/materialBinding.ts`), named `__zee_style_extra`, `userData.zeeHelper = true` (exports skip them), `userData.noShadow = true`, and no outline id of their own (the outline pass gives `__zee_style_extra` and `__zee_shell` children their parent mesh's id). `isZeeHelper(o)` (`stage/zeeHelper.ts`) is true for those names and for any `userData.zeeHelper === true`; the binder, outline ids, animation retiming, shadows and the exporter all skip such objects, so your `materialFor` never sees them. Remove them in `dispose` and in the next `attach`.

**Time and quality.** `setTime(t)` and `frame.time` are the stage time (scene timeline, object clock; each export frame sets it), so an animated style must be a pure function of it, never of wall time. `setQuality`: viewport chip (`low` = draft, `normal`), renders and exports always `high`.

## The style sheet

```bash
ZEE_CHROMIUM_PATH=<chromium> pnpm styles:sheet --style toon          # docs/media/styles/toon.png
pnpm styles:sheet --style toon,ink --out /tmp/sheets                  # several, elsewhere
node scripts/style-sheet.mjs --style ocean --time 1.5 --out /tmp/sheets   # animated styles: ocean-t1.5.png (t=0 without --time; --suffix=-x renames, use the = form for values starting with -)
```

It builds the engine, cli and app node bundle (running `node scripts/style-sheet.mjs` directly skips that: a catalog change reaching the Node side needs `pnpm --filter @zee-tool/engine build` first; the app side reads the engine source), makes a temporary workspace (never `examples/zee`), and renders through the headless RenderView: top left a scene (sphere, rounded box, torus knot), top right the procedural character in a walk pose, bottom left the delivery box prop, bottom right the checker-textured GLB (`packages/engine/test/fixtures/checker.glb`, from `pnpm fixtures`). Styles whose default background is `auto` get the biscuit ground. Look at the PNG yourself and compare it with the reference image of the plan.

## Pitfalls

- **WebGL2 fallback.** Headless Chromium and many machines run the WebGL2 backend. Avoid compute and storage buffers; keep loops bounded; test with the e2e probe (`styles.spec.ts`), which runs WebGL2. If something needs WebGPU, declare the fallback in the catalog description and branch on `ctx.backend`.
- **Transparent renders.** Never paint the background in `post` without `frame.transparent`; prefer `backgroundNode`. Effects that add to every pixel (grain, halftone paper) must be multiplied by `1 - frame.transparent` outside the content, or by the content alpha.
- **Skinned meshes.** Node materials skin automatically; anything you add under a skinned mesh must itself be a `SkinnedMesh` bound to the same skeleton. Shadows: `flat` uses the current pose, shadow maps too.
- **Disposal.** `dispose` must free every material, geometry, render target and light you made and remove what you added under the content. The e2e switches through every style twice and checks the scene goes back to its baseline.
- **Shadow maps.** Change resolution through `shadow.mapSize` only; never dispose or null `light.shadow.map` (the node shadow owns that render target).
- **Colour spaces.** Uniform colours from `#rrggbb` go through `Color.set` (linear working space); maps are sRGB-decoded by `texture()`. Mix in linear unless the reference is about print/ink colours, then mix after `renderOutput` like the outline does.
- **Shared materials.** One cached material serves every mesh with the same source key; per-mesh data belongs in attributes or `onObjectUpdate` uniforms, not in the material.
