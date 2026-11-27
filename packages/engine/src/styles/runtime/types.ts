// Browser-only (three/webgpu): what a style runtime is and what the Stage hands it. One runtime per applied style;
// `stage/styleBinding.ts` creates it from the registered factory, puts its parts in the stage and disposes it on switch.
import type { Box3, Camera, Color, Material, Mesh, Object3D, Side, Texture } from 'three'
import type { Node, UniformNode } from 'three/webgpu'
import type { Look } from '../../schema/look.js'
import type { Vec3 } from '../../schema/common.js'
import type { LookUniforms } from '../../shaders/lookUniforms.js'
import type { StyleId } from '../ids.js'
import type { PartTag } from '../parts.js'
import type { EffectiveLook, StyleDef, StyleParamValues } from '../params.js'

// TSL node types are too strict to spell out for every graph; runtimes return any node of the right shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyNode = Node | any

/** Viewport quality chip (`low` = draft) and renders (`high`); heavy settings (shell count, AO samples) scale with it. */
export type StyleQuality = 'low' | 'normal' | 'high'

/** Renderer backend the stage runs on; a style that cannot do something on WebGL2 declares its fallback. */
export type StyleBackend = 'webgpu' | 'webgl2'

/**
 * One material slot of one mesh, as authored: what `materialFor` restyles. Colours are linear (three's working
 * space). Code-modeled objects give every part its own material colour; GLBs bring maps and vertex colours.
 */
export interface StyleSource {
  /** Base colour (linear; a copy). */
  color: Color
  /** Base colour map (sRGB), or null. Keep it: a style tints the texture, it does not drop it. */
  map: Texture | null
  /** The geometry's `color` attribute multiplies the base colour. */
  vertexColors: boolean
  opacity: number
  transparent: boolean
  alphaTest: number
  side: Side
  /** The mesh is a SkinnedMesh (node materials skin automatically; nothing to set). */
  skinned: boolean
  /** The geometry has morph targets (applied automatically too). */
  morphs: boolean
  /** Index of this slot in a multi-material mesh (0 otherwise). */
  slot: number
  /** The authored material (do not mutate or dispose it). */
  material: Material
  mesh: Mesh
  /** The part string of the slot (`userData.part`, e.g. `garment:sweater`, or a tagged slot name); null when untagged. */
  part: string | null
  /** The part's tag (`skin`, `hair`, `garment`, `footwear`, `accessory`, `prop`); null when untagged. See `styles/parts.ts`. */
  tag: PartTag | null
}

/** What the Stage shows, at rest (part motions at their rest pose); given to `attach` when it changes. */
export interface StyleContent {
  /** Object mode: the object root; scene mode: each instance's content. */
  roots: Object3D[]
  /** Height of the ground plane (object: lowest point of the object; scene: 0). */
  groundY: number
  /** Bounds of every root (empty box when nothing is shown). */
  bounds: Box3
  mode: 'object' | 'scene'
}

/** Per-frame values, given to `frame` before each draw (viewport and every export frame). */
export interface StyleFrame {
  camera: Camera
  /** World-space unit vector toward the key light (the look light, following the camera when asked). */
  keyDirection: Vec3
  /** Camera azimuth around the orbit target in degrees (for lights that follow the camera). */
  cameraAzimuth: number
  /** Stage time in seconds (the scene timeline, or the object clock); same value `setTime` received. */
  time: number
  /** The frame is rendered with a transparent background (alpha output): skip background compositing. */
  transparent: boolean
  /** Drawing buffer size in device px. */
  width: number
  height: number
  /** Device px per output px: pixel ratio × render supersample (viewport: the DPR; renders: the supersample). */
  pixelScale: number
}

/** Shared uniforms of the post stage and of screen-space materials, written by the Stage every frame. */
export interface StyleFrameUniforms {
  /** Drawing buffer size in device px. */
  resolution: UniformNode<'vec2'>
  /** Device px per output px (pixel ratio × supersample). A pixel grid N output px wide is N × pixelScale device px. */
  pixelScale: UniformNode<'float'>
  /** Device pixel ratio (1 in renders). */
  dpr: UniformNode<'float'>
  /** Render supersample (1 in the viewport, 1/2/4 in renders). */
  supersample: UniformNode<'float'>
  /** 1 while the frame renders with a transparent background. */
  transparent: UniformNode<'float'>
  /** Stage time in seconds. */
  time: UniformNode<'float'>
  near: UniformNode<'float'>
  far: UniformNode<'float'>
  /** 1 for an orthographic camera. */
  ortho: UniformNode<'float'>
}

/** Input of a style's post stage. Textures are three pass texture nodes: sample them with `.sample(uv)`. */
export interface PostInput {
  /** Scene colour (linear, before tone mapping and the output transform), vec4 with alpha. */
  color: AnyNode
  /** The scene pass (MSAA) node: `getTextureNode('output' | 'depth')`. */
  scenePass: AnyNode
  /** Scene depth texture node (device depth 0..1). */
  depth: AnyNode
  /**
   * Id/normal pass texture node (no MSAA, nearest): rgb = view-space normal, a = outline id (0/1 background, ≥ 2 a
   * part). Created on first access, shared with the outline pass.
   */
  readonly ids: AnyNode
  /** Depth texture node of the id pass (matches `ids`). */
  readonly idsDepth: AnyNode
  frame: StyleFrameUniforms
  /** The camera the frame is drawn with (the pipeline rebuilds the style post when it changes; build AO/DOF against it). */
  camera: Camera
}

/** The look in effect, with the automatic background resolved by the Stage (view, scene or stage colour). */
export interface StyleEnv {
  /** Background, key light, outline and shadow in effect (params over legacy fields over style defaults). */
  effective: EffectiveLook
  /** Background colour and dark tone in effect (#rrggbb), also when `effective.background` is 'auto'. */
  background: { color: string; dark: string; auto: boolean }
}

/** What the factory receives. Everything a runtime needs from the Stage is here. */
export interface StyleContext {
  id: StyleId
  def: StyleDef
  /** Resolved parameter values (every parameter of `def`), keyed `<group>.<key>`. */
  params: StyleParamValues
  /** The resolved look (raw file fields). */
  look: Look
  /** The look in effect (see `StyleEnv`); `update` receives the new one on every change. */
  env: StyleEnv
  /** Shared look uniforms: key light direction, background hue and dark tone (linear), pixel size. */
  uniforms: LookUniforms
  /** Shared per-frame uniforms (resolution, pixel scale, time…). */
  frame: StyleFrameUniforms
  quality: StyleQuality
  backend: StyleBackend
  /** Rebuild the post graph (call after a change `post` must reflect structurally, e.g. a pass turned on). */
  invalidatePost(): void
  /** Swap every mesh's material again (call when `materialFor` would now return different materials). */
  invalidateMaterials(): void
  /** Adds a line to the material report. */
  warn(message: string): void
}

/**
 * A style applied to the stage. The binding reads `lights`, `ground`, `backgroundNode` and `extras` after creation
 * and after every `attach`; `update` is called on every parameter change and must not rebuild what uniforms can do.
 */
export interface StyleRuntime {
  /** Material for one slot of a mesh showing its own materials (`materials: []`); null keeps the authored one. */
  materialFor(source: StyleSource): Material | null
  /** Light rig added to the scene. A non-empty rig hides the stage's default lights and the scene's lighting rig. */
  lights: Object3D[]
  /** Keep the stage/scene lights even though `lights` is not empty (or hide them with an empty rig: false). */
  keepSceneLights?: boolean
  /** Ground (shadow catcher, flat shadow, water…) added to the scene. */
  ground?: Object3D
  /** Background node (solid, gradient, sky) drawn behind everything; skipped for transparent renders. */
  backgroundNode?: AnyNode
  /** Post stage between the scene pass and the scene's own effects / outline; returns linear vec4 colour. */
  post?(input: PostInput): AnyNode
  /** Extra objects added to the scene (water plane, sky mesh). Objects that must follow a mesh go under it in `attach`. */
  extras?: Object3D[]
  /**
   * Image-based lighting while the style is active: `undefined` keeps the scene's environment, `null` turns it off
   * (the style's own rig is the only light), a texture replaces it. Read after creation, after every `update` and
   * `attach`; the Stage restores the scene's environment when the style goes away.
   */
  environment?(): Texture | null | undefined
  /** Called on every parameter change (no rebuild when uniforms can do it). */
  update(params: StyleParamValues, look: Look, env: StyleEnv): void
  /** Stage time in seconds; an animated style must be a pure function of it. */
  setTime(t: number): void
  setQuality(q: StyleQuality): void
  /** The content changed (load, reload, scene edit): fit lights and ground, build shells. */
  attach?(content: StyleContent): void
  /** Before each draw. */
  frame?(frame: StyleFrame): void
  /** Releases every GPU resource and removes anything added under the content. */
  dispose(): void
}

export type StyleFactory = (ctx: StyleContext) => StyleRuntime
