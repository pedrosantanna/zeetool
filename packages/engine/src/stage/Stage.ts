import {
  type AnimationClip,
  BoxGeometry,
  Box3,
  type BufferGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Light,
  MathUtils,
  Mesh,
  MOUSE,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sphere,
  Texture,
  Vector2,
  Vector3,
} from 'three'
import { MeshStandardNodeMaterial, type WebGPURenderer } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { wrapTime } from '../anim/timeline.js'
import { LIGHTING_PRESETS } from '../lighting/presets.js'
import { buildEnvironment, type EnvironmentHandle } from '../lighting/environment.js'
import { buildLightRig } from '../lighting/rig.js'
import { PostPipeline } from '../post/pipeline.js'
import { assignOutlineIds } from '../post/outline.js'
import { pixelWorldSize } from '../post/outlineMath.js'
import { azimuthOf, boundsWithShadow, illustrationTones, isoDirection, lightDirection } from '../lighting/illustration.js'
import { PartMotion } from '../rig/entry.js'
import { explodeParts, explodeShifts, PartExplode } from '../rig/explode.js'
import { ZEE_ROOT_NAME } from '../rig/motions.js'
import { autoDarkTone, type Look, resolveLook } from '../schema/look.js'
import { createLookUniforms, type LookUniforms } from '../shaders/lookUniforms.js'
import { LookShadows } from './lookShadows.js'
import type { Vec3 } from '../schema/common.js'
import type { MaterialSpec } from '../schema/material.js'
import type { ObjectFile } from '../schema/object.js'
import type {
  LightingPresetId,
  SceneCamera,
  SceneEnvironment,
  SceneFile,
  SceneInstance,
  SceneTransform,
} from '../schema/scene.js'
import type { MaterialReport } from '../shaders/createMaterial.js'
import type { ParamDef } from '../shaders/params.js'
import { ZEE_HTTP_PREFIX } from '../workspace/protocol.js'
import { CAMERA_PRESETS, type CameraPreset, type Projection } from './cameraPresets.js'
import { type Backend, createRenderer } from './createRenderer.js'
import { FrameStats } from './FrameStats.js'
import { type AnimationInfo, collectExportClips, deformMeshes, disposeOriginals, instanceAnimation, RigPlayer } from './animationTime.js'
import { loadMesh } from './loadMesh.js'
import { wrapInZeeRoot } from './zeeRoot.js'
import { loadRig, type RigInstance } from './rigLoader.js'
import { RigOverlay } from './rigOverlay.js'
import { type RigTreeNode, rigTree } from '../rig/tree.js'
import { MaterialBinder } from './materialBinding.js'
import { isZeeHelper } from './zeeHelper.js'
import { StyleBinding, type StyleBindingState } from './styleBinding.js'
import { type ResolvedLookStyle, resolveLookStyle } from '../styles/catalog.js'
import { normalizeStyleId, type StyleId } from '../styles/ids.js'
import type { StyleEnv, StyleQuality } from '../styles/runtime/types.js'
import {
  animatedState,
  environmentKey,
  type GizmoEvent,
  type GizmoMode,
  instanceLoadError,
  isClick,
  objectFileText,
  resolveInstancePath,
  resolveSceneAsset,
  type SceneDeps,
  type SceneReport,
  toSceneTransform,
} from './sceneGraph.js'
import type { RenderPreset } from '../render/presets.js'
import { renderImage, type RenderHooks, type RenderResult } from '../render/renderImage.js'
import { exportRoot, type ExportOptions, type ExportResult } from '../export/exportObject.js'
import { type ExportFormat, exportFormatInfo } from '../export/formats.js'
import { renderGif as encodeGif } from '../render/renderGif.js'
import {
  type FrameSource,
  renderVideo as encodeVideo,
  type TurntableControl,
  type VideoRenderOptions,
  type VideoResult,
} from '../render/renderVideo.js'
import { DEFAULT_OBJECT_VIDEO_SECONDS, type VideoPreset } from '../render/videoPresets.js'

export interface StageOptions {
  canvas: HTMLCanvasElement
  /** default 0x1e1e1e */
  background?: number
  /** Absolute URL that `builtin:` texture refs resolve against, ending with `/`. Default: the app's `/__zee/builtin/` route. */
  builtinBaseUrl?: string
  /** Use the WebGL2 backend even when WebGPU is available. Default: only when `navigator.gpu` is absent. */
  forceWebGL?: boolean
}

const FOV = 45
const FRAME_MARGIN = 1.2
const WORLD_UP = new Vector3(0, 1, 0)
const PLACEHOLDER_SIZE = 0.25
const PLACEHOLDER_COLOR = 0x808080
const PLACEHOLDER_NAME = '__zee_placeholder'
/** Default sun of object mode: 45° elevation, height equal to the horizontal distance (sqrt(5² + 5²)). */
const SUN_POSITION = new Vector3(5, Math.SQRT2 * 5, 5)

/** What `setLook` accepts: any subset of the look; missing fields take the defaults. */
export type LookInput = { [K in keyof Look]?: Look[K] extends object ? Partial<Look[K]> | Look[K] : Look[K] }

/** Disposes geometries, materials and the textures those materials reference (GLB maps). */
function disposeObject(root: Object3D): void {
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose()
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      for (const m of materials) {
        for (const value of Object.values(m)) if (value instanceof Texture) value.dispose()
        m.dispose()
      }
    }
  })
}

function defaultBuiltinBaseUrl(): string {
  return new URL(`${ZEE_HTTP_PREFIX}/builtin/`, globalThis.location?.href ?? 'http://localhost/').href
}

/** Procedural build warnings `loadMesh` stored on the object (e.g. `procedural mesh is empty`). */
function meshWarnings(root: Object3D): string[] {
  const out: string[] = []
  root.traverse((node) => {
    const w: unknown = node.userData.zeeWarnings
    if (Array.isArray(w)) for (const x of w) if (typeof x === 'string') out.push(x)
  })
  return out
}

function setTransform(obj: Object3D, t: { position: Vec3; rotation: Vec3; scale: Vec3 }): void {
  obj.position.set(t.position[0], t.position[1], t.position[2])
  obj.rotation.set(
    MathUtils.degToRad(t.rotation[0]),
    MathUtils.degToRad(t.rotation[1]),
    MathUtils.degToRad(t.rotation[2]),
  )
  obj.scale.set(t.scale[0], t.scale[1], t.scale[2])
}

function enableShadows(root: Object3D): void {
  root.traverse((node) => {
    if (node instanceof Mesh && !isZeeHelper(node)) {
      node.castShadow = true
      node.receiveShadow = true
    }
  })
}

function placeholderBox(): Mesh {
  const s = PLACEHOLDER_SIZE
  const mesh = new Mesh(new BoxGeometry(s, s, s), new MeshStandardNodeMaterial({ color: PLACEHOLDER_COLOR }))
  mesh.name = PLACEHOLDER_NAME
  return mesh
}

/** Puts `problems` on a report only when there are any (RF4). */
function withProblems<T extends MaterialReport>(report: T, problems: string[]): T {
  return problems.length > 0 ? { ...report, problems } : report
}

/**
 * The clip player for a loaded object (`loadRig`), or null when the object has neither a rig nor
 * animations. Rig problems come back for the report; loops on an object without a rig are reported too.
 */
async function buildPlayer(
  file: ObjectFile,
  root: Object3D,
): Promise<{ player: RigPlayer | null; problems: string[]; rig: RigInstance | null }> {
  if (!file.rig && file.animations.length === 0) return { player: null, problems: [], rig: null }
  const glbClips: unknown = root.userData.zeeClips
  const rig = await loadRig(file, root, Array.isArray(glbClips) ? (glbClips as AnimationClip[]) : [])
  const problems = [...rig.problems]
  if (!file.rig) {
    for (const a of file.animations) if (a.source.kind === 'loop') problems.push(`Animation "${a.id}": loops need a rig`)
  }
  return { player: new RigPlayer(rig.root, rig.clips, file.animations), problems, rig }
}

/** Object-mode runtime state of the loaded object: what `setObject` can reuse when only deformers, rig or animations change. */
interface ObjectRuntime {
  /** JSON of the mesh source the object was loaded from. */
  meshKey: string
  baseUrl: string
  /** `model` meshes: module version the mesh was built from (see `SetObjectOptions.modelVersion`). */
  modelVersion: number
  /** JSON of `[rig, animations]` the player was built from. */
  rigKey: string
  player: RigPlayer | null
  /** The loaded rig (bone map and root) the skeleton overlay draws; null without rig or animations. */
  rig: RigInstance | null
  problems: string[]
  /** mesh → original geometry, for meshes the deformers replaced. */
  originals: Map<Mesh, BufferGeometry>
  /** The file's `activeAnimation` last applied. */
  fileActive: string | null
}

/** One scene instance: `root` (instance transform) > `inner` (object file transform) > `content` (mesh or placeholder). */
interface InstanceEntry {
  id: string
  /** Workspace path of the object file. */
  path: string
  root: Group
  inner: Group
  content: Object3D
  /** null for the placeholder of a failed load. */
  binder: MaterialBinder | null
  /** `objectFileText` of the loaded object; null when the load failed. */
  text: string | null
  objectMaterials: MaterialSpec[]
  error: string | null
  warnings: string[]
  /** Clip player on `content`; null without rig/animations or for a placeholder. */
  player: RigPlayer | null
  /** Rig problems of the object (RF4). */
  problems: string[]
  /** The object's `activeAnimation`, played when the instance has no `animation` field. */
  activeAnimation: string | null
  /** The object's animation ids, to report an instance `animation` that names none of them. */
  animationIds: string[]
  /** mesh → original geometry, for meshes the object's deformers replaced. */
  originals: Map<Mesh, BufferGeometry>
  /** `model` meshes: module version the mesh was built from. */
  modelVersion: number
  /** Idle of the object's parts, posed from the scene time (scenes play no entry); null without `motion.idle`. */
  motion: PartMotion | null
}

interface PreparedInstance {
  inst: SceneInstance
  entry: InstanceEntry
  reused: boolean
  report: MaterialReport & { error: string | null }
}

interface PreparedEnvironment {
  key: string
  handle: EnvironmentHandle | null
  reused: boolean
  warning: string | null
}

type Mode = 'object' | 'scene'

export interface SetObjectOptions {
  /** Keep the camera where it is when the object is loaded (no re-framing). */
  keepCamera?: boolean
  /**
   * Version of the `*.model.js` modules (bump when one changes on disk, like `applyMaterials`' `moduleVersion`):
   * a `model` mesh loaded at another version is rebuilt instead of kept. Omitted keeps the last version passed.
   */
  modelVersion?: number
}

/** Background of the interactive viewport (`setViewOptions`); renders keep the stage or look background. */
export type ViewBackground = 'default' | 'light' | 'transparent' | { color: string }

/** What a primary-button drag on the canvas does. */
export type NavigateTool = 'orbit' | 'pan' | 'zoom'

/** Interactive-viewport options: never part of a render or export. */
export interface ViewOptions {
  /** The editor grid (renders and exports always hide it). Default true. */
  grid: boolean
  /** Object mode: viewport background where the look has no explicit background. Default 'default' (#1e1e1e). */
  background: ViewBackground
  /** A soft contact shadow under content that has no look (a look's own `shadow` wins). Default false. */
  contactShadow: boolean
}

/** `light` view background: the illustration biscuit ground. */
export const VIEW_LIGHT_BACKGROUND = '#F4F1ED'

const NAVIGATE_BUTTON: Record<NavigateTool, MOUSE> = { orbit: MOUSE.ROTATE, pan: MOUSE.PAN, zoom: MOUSE.DOLLY }

/** Motion state of the object-mode object (`motion` in the object file). */
export interface MotionState {
  entry: boolean
  idle: boolean
  /** Seconds the entry takes; idle time starts there (0 without entry). */
  entryDuration: number
  /** Current motion time in seconds. */
  time: number
  playing: boolean
}

/** The content node part motion runs on: the single child of the `zeeRoot` motion node, or null. */
function motionRoot(outer: Object3D): Object3D | null {
  const zr = outer.getObjectByName(ZEE_ROOT_NAME)
  return zr && zr.children.length === 1 ? zr.children[0]! : null
}

function motionKey(file: ObjectFile): string {
  return JSON.stringify(file.motion ?? null)
}

/** Whether a fresh `setObject` load frames the view. */
export function shouldFrameObject(opts?: SetObjectOptions): boolean {
  return opts?.keepCamera !== true
}

/** One viewport: renderer, scene, cameras, orbit controls, and either one object or one scene. */
export class Stage {
  readonly backend: Backend
  readonly stats = new FrameStats()

  private readonly renderer: WebGPURenderer
  private readonly canvas: HTMLCanvasElement
  private readonly scene = new Scene()
  private readonly perspective: PerspectiveCamera
  private readonly orthographic: OrthographicCamera
  private camera: PerspectiveCamera | OrthographicCamera
  private readonly controls: OrbitControls
  private readonly helpers: Object3D[] = []
  private readonly defaultLights: Object3D[] = []
  private readonly defaultBackground: Color
  private readonly builtinBaseUrl: string
  private object: Object3D | null = null
  private objectRuntime: ObjectRuntime | null = null
  /** Object-mode animation clock (seconds); advanced by real time only while `animPlaying`. */
  private animClock = 0
  private animPlaying = false
  private lastAnimTick: number | null = null
  private readonly materials: MaterialBinder
  private loadToken = 0
  private width: number
  private height: number
  private running = false
  private rafId: number | null = null
  private lastFrame: number | null = null
  private disposed = false

  // Scene mode
  private modeValue: Mode = 'object'
  private sceneToken = 0
  private sceneFile: SceneFile | null = null
  private scenePath = ''
  private readonly instances = new Map<string, InstanceEntry>()
  private readonly instanceGroup = new Group()
  private rig: Group | null = null
  private rigPreset: LightingPresetId | null = null
  private env: { key: string; handle: EnvironmentHandle | null } | null = null
  private readonly sceneBackground = new Color()
  private readonly post: PostPipeline
  /** JSON of the file camera last applied, so reloads do not reset the user's orbit unless the file changed it. */
  private appliedCamera: string | null = null
  private timeValue = 0
  private isPlaying = false
  private lastTick: number | null = null
  private exporting = false
  private readonly rigOverlay = new RigOverlay()
  /** Wanted visibility of the skeleton overlay; it draws only in object mode. */
  private rigVisibleValue = false
  /** True while a render or export hides the editor helpers. */
  private rigHelpersHidden = false
  private readonly timeListeners = new Set<(t: number, playing: boolean) => void>()

  // Look (illustration renderer)
  /** Shared uniforms every look material reads (key light, background tones, pixel size). */
  readonly lookUniforms: LookUniforms = createLookUniforms()
  private lookValue: Look | null = null
  private readonly lookShadows = new LookShadows()
  private readonly lookBackground = new Color()
  /** The orthographic projection was chosen by an illustration look's default camera, not by the user. */
  private lookAutoOrtho = false
  private renderSupersample = 1
  /** Style of the look (catalog definition, parameter values, look fields in effect); null without a look. */
  private lookStyle: ResolvedLookStyle | null = null
  /** Applies the look's style runtime (materials, lights, ground, background, post, extras). */
  private readonly styles: StyleBinding
  /** Object-mode style clock (seconds): real time in the viewport, the frame time in exports. */
  private objectTime = 0
  /** Style quality of the viewport (renders use 'high'). */
  private viewQuality: StyleQuality = 'normal'
  private readonly sun: DirectionalLight
  /** Version of `*.model.js` modules last passed (`SetObjectOptions.modelVersion` / `SceneDeps.modelVersion`). */
  private modelVersion = 0
  private motion: PartMotion | null = null
  /** Exploded view of the loaded object's parts (`look.explode`); null until one is asked for. */
  private explode: PartExplode | null = null
  private motionKeyValue = 'null'
  private motionClock = 0
  private motionPlaying = false
  private lastMotionTick: number | null = null
  private view: ViewOptions = { grid: true, background: 'default', contactShadow: false }
  private readonly viewBackgroundColor = new Color()
  private navigateTool: NavigateTool = 'orbit'

  // Selection and gizmo
  private selectedId: string | null = null
  private readonly gizmo: TransformControls
  private readonly gizmoHelper: Object3D
  private draggingId: string | null = null
  private gizmoGesture = false
  private pointerDown: { x: number; y: number } | null = null
  private readonly raycaster = new Raycaster()
  private readonly pickListeners = new Set<(instanceId: string | null) => void>()
  private readonly gizmoListeners = new Set<(e: GizmoEvent) => void>()

  static async create(opts: StageOptions): Promise<Stage> {
    const { renderer, backend } = await createRenderer(opts.canvas, opts.forceWebGL)
    return new Stage(opts, renderer, backend)
  }

  private constructor(opts: StageOptions, renderer: WebGPURenderer, backend: Backend) {
    this.renderer = renderer
    this.backend = backend
    this.builtinBaseUrl = opts.builtinBaseUrl ?? defaultBuiltinBaseUrl()
    this.materials = new MaterialBinder({ builtinBaseUrl: this.builtinBaseUrl, look: this.lookUniforms })
    const { canvas } = opts
    this.canvas = canvas
    this.width = Math.max(1, canvas.clientWidth || canvas.width)
    this.height = Math.max(1, canvas.clientHeight || canvas.height)
    // Cap at 2 so 3x displays do not quadruple the fill cost.
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, 2))
    renderer.setSize(this.width, this.height, false)

    this.defaultBackground = new Color(opts.background ?? 0x1e1e1e)
    this.scene.background = this.defaultBackground
    const grid = new GridHelper(10, 10)
    const hemi = new HemisphereLight(0xffffff, 0x444444, 1)
    const sun = new DirectionalLight(0xffffff, 2)
    sun.position.copy(SUN_POSITION)
    this.sun = sun
    this.helpers.push(grid, hemi, sun)
    this.defaultLights.push(hemi, sun)
    this.scene.add(grid, hemi, sun)
    this.instanceGroup.name = '__zee_instances'
    this.scene.add(this.instanceGroup)
    this.lookShadows.setMode('none')
    this.scene.add(this.lookShadows.group)

    this.perspective = new PerspectiveCamera(FOV, this.width / this.height, 0.01, 1000)
    this.orthographic = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
    this.camera = this.perspective
    const iso = CAMERA_PRESETS.iso.direction
    this.perspective.position.set(iso[0], iso[1], iso[2]).multiplyScalar(5)
    this.perspective.lookAt(0, 0, 0)

    // Registered before the gizmo's own listeners, so the gizmo's `mouseDown` (fired from its pointerdown)
    // always comes after the reset below.
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointerup', this.onPointerUp)

    this.controls = new OrbitControls(this.perspective, canvas)
    this.controls.enableDamping = true
    // Presets like top/bottom set a non-Y `up`; OrbitControls orbits around world Y, so restore it as
    // soon as the user starts orbiting. The view does not jump: the clamped orbit position projects
    // world Y onto the same screen-up the preset used.
    this.controls.addEventListener('start', () => {
      if (!this.camera.up.equals(WORLD_UP)) this.camera.up.copy(WORLD_UP)
    })
    this.controls.update()

    this.gizmo = new TransformControls(this.camera, canvas)
    this.gizmoHelper = this.gizmo.getHelper()
    this.gizmoHelper.visible = false
    this.scene.add(this.gizmoHelper)
    this.gizmo.addEventListener('dragging-changed', (e) => {
      this.controls.enabled = !e.value
    })
    this.gizmo.addEventListener('mouseDown', () => {
      this.gizmoGesture = true
      this.draggingId = this.selectedId
      this.emitGizmo('start')
    })
    this.gizmo.addEventListener('objectChange', () => this.emitGizmo('change'))
    this.gizmo.addEventListener('mouseUp', () => {
      this.emitGizmo('end')
      this.draggingId = null
    })

    this.post = new PostPipeline(renderer, this.scene, this.camera)
    this.styles = new StyleBinding({
      scene: this.scene,
      post: this.post,
      lookUniforms: this.lookUniforms,
      backend,
      binders: () => [this.materials, ...[...this.instances.values()].flatMap((e) => (e.binder ? [e.binder] : []))],
    })
  }

  /** `'scene'` after a `setScene`, `'object'` otherwise. */
  get mode(): Mode {
    return this.modeValue
  }

  /** Exports what is shown (the object, or every scene instance) in `format`; helpers are excluded. */
  exportCurrent(format: ExportFormat, opts: ExportOptions): Promise<ExportResult> {
    const root = this.modeValue === 'scene' ? this.instanceGroup : this.object
    if (!root) return Promise.reject(new Error('Nothing to export: no object or scene is loaded'))
    // Animations default to the clips of the rig players shown; `[]` opts out.
    const animations =
      opts.animations ??
      (exportFormatInfo(format).animation
        ? collectExportClips(
            this.modeValue === 'scene'
              ? [...this.instances.values()].map((e) => ({ prefix: e.id, player: e.player }))
              : [{ player: this.objectRuntime?.player ?? null }],
          )
        : undefined)
    // The clone is taken synchronously at the start of exportRoot, so the file gets the parts' rest pose.
    return this.atRest(() => exportRoot(root, format, animations ? { ...opts, animations } : opts))
  }

  // -------------------------------------------------------------------------------------------
  // Object mode
  // -------------------------------------------------------------------------------------------

  /**
   * Loads the mesh, applies the deformers (non-skinned meshes), builds the rig and clip player, applies
   * the transform and the materials, and plays `activeAnimation` in a loop. Rejects with `MeshLoadError`
   * when the mesh cannot load; material and rig problems never reject, they come back in the report
   * (`problems` for the rig, RF4). Called again with the same non-GLB mesh source and base URL, the loaded
   * mesh is kept: deformers are re-applied from the original geometry, the player is rebuilt only when
   * the rig or animations changed, and the view is not re-framed. Leaves scene mode. A fresh load frames the view unless `opts.keepCamera`.
   */
  async setObject(file: ObjectFile, baseUrl: string, opts?: SetObjectOptions): Promise<MaterialReport> {
    const token = ++this.loadToken
    this.sceneToken++ // supersedes an unfinished setScene
    if (opts?.modelVersion !== undefined) this.modelVersion = opts.modelVersion
    const modelVersion = this.modelVersion
    const meshKey = file.adapt && file.adapt.length > 0 ? JSON.stringify([file.mesh, file.adapt]) : JSON.stringify(file.mesh)
    const rt = this.objectRuntime
    // GLB files and model modules can change on disk under the same JSON: a GLB always reloads, a model when its version moved.
    const sameSource = file.mesh.kind !== 'glb' && (file.mesh.kind !== 'model' || rt?.modelVersion === modelVersion)
    if (this.modeValue === 'object' && this.object && rt && sameSource && rt.meshKey === meshKey && rt.baseUrl === baseUrl) {
      return this.updateObject(file, this.object, rt, token)
    }
    const next = wrapInZeeRoot(await loadMesh(file.mesh, baseUrl, { modelVersion, adapt: file.adapt }))
    if (token !== this.loadToken || this.disposed) {
      disposeObject(next)
      return { warnings: [], error: null }
    }
    const originals = new Map<Mesh, BufferGeometry>()
    const deformWarnings = deformMeshes(next, file.deformers, originals)
    const { player, problems, rig } = await buildPlayer(file, next)
    if (token !== this.loadToken || this.disposed) {
      player?.dispose()
      disposeObject(next)
      disposeOriginals(originals)
      return { warnings: [], error: null }
    }
    if (this.modeValue === 'scene') this.clearScene()
    this.disposeCurrentObject()
    this.object = next
    this.objectRuntime = {
      meshKey,
      baseUrl,
      modelVersion,
      rigKey: JSON.stringify([file.rig, file.animations]),
      player,
      rig,
      problems,
      originals,
      fileActive: file.activeAnimation,
    }
    this.materials.attach(next, baseUrl)
    this.scene.add(next)
    this.syncRigOverlay()
    this.applyTransform(file.transform)
    this.startObjectAnimation(file.activeAnimation)
    this.lookValue = file.look ? resolveLook(file.look) : null
    this.applyLook()
    this.refreshLookContent()
    this.setupMotion(file)
    this.syncExplode(true)
    // Framed after the exploded view is built, so the spread parts are inside the frame.
    if (shouldFrameObject(opts)) {
      this.applyLookCamera()
      this.frameObject()
    }
    this.objectTime = 0
    const report = await this.applyMaterials(file.materials)
    return withProblems({ warnings: [...meshWarnings(next), ...deformWarnings, ...report.warnings, ...this.styles.warnings], error: report.error }, problems)
  }

  /**
   * Object mode: plays animation `id` from 0 in a loop (`null` stops and returns to the rest pose). An id
   * without a clip also goes to the rest pose. Ignored in scene mode, where the timeline poses instances.
   */
  playAnimation(id: string | null): void {
    if (this.modeValue !== 'object') return
    this.startObjectAnimation(id)
  }

  /** Object mode: stops the animation clock and keeps the current pose; `playAnimation(id)` resumes (from 0). */
  pauseAnimation(): void {
    if (this.modeValue !== 'object') return
    this.animPlaying = false
    this.lastAnimTick = null
  }

  /** Object mode: names of the clips stored in the loaded GLB (`userData.zeeClips`); empty for other meshes and in scene mode. */
  glbClipNames(): string[] {
    if (this.modeValue !== 'object') return []
    const clips: unknown = this.object?.userData.zeeClips
    if (!Array.isArray(clips)) return []
    return clips.flatMap((c: unknown) => {
      const name = (c as { name?: unknown } | null)?.name
      return typeof name === 'string' && name !== '' ? [name] : []
    })
  }

  /** Object mode: poses the current animation at clock time `t` (seconds; deterministic, for exports and scrubbing). Pauses playback. */
  setAnimationTime(t: number): void {
    if (this.modeValue !== 'object') return
    this.animPlaying = false
    this.animClock = Number.isFinite(t) ? t : 0
    this.lastAnimTick = null
    const player = this.objectRuntime?.player
    if (player) player.pose(this.animClock)
  }

  /** Object mode: the playable animations, `duration` in clock seconds (clip length ÷ speed). Empty in scene mode. */
  get animations(): AnimationInfo[] {
    if (this.modeValue !== 'object') return []
    return this.objectRuntime?.player?.animations ?? []
  }

  /** Object mode: true while an animation plays in the render loop. */
  get animationPlaying(): boolean {
    return this.modeValue === 'object' && this.animPlaying
  }

  // -------------------------------------------------------------------------------------------
  // Part motion (entry and idle, rig/entry.ts)
  // -------------------------------------------------------------------------------------------

  /** Object mode: entry and idle of the loaded object's parts; null when its file has no `motion` (and in scene mode). */
  get motionState(): MotionState | null {
    const m = this.modeValue === 'object' ? this.motion : null
    if (!m) return null
    return { entry: m.flags.entry, idle: m.flags.idle, entryDuration: m.entryDuration, time: this.motionClock, playing: this.motionPlaying }
  }

  /** Object mode: plays the entry again from the start, then the idle (a fresh `setObject` does this too). */
  replayEntry(): void {
    if (this.modeValue !== 'object' || !this.motion) return
    this.motionClock = 0
    this.lastMotionTick = null
    this.motionPlaying = true
    this.motion.pose(0)
  }

  /** Object mode: poses entry/idle at motion time `t` (seconds; deterministic) and pauses it; `replayEntry` resumes. */
  setMotionTime(t: number): void {
    if (this.modeValue !== 'object' || !this.motion) return
    this.motionPlaying = false
    this.lastMotionTick = null
    this.motionClock = Number.isFinite(t) ? Math.max(0, t) : 0
    this.motion.pose(this.motionClock)
  }

  /** (Re)builds the part motion from the file's `motion`; the entry starts from 0. */
  private setupMotion(file: ObjectFile): void {
    this.explode?.suspend()
    this.motion?.restPose()
    this.motion = null
    this.motionKeyValue = motionKey(file)
    this.motionClock = 0
    this.lastMotionTick = null
    this.motionPlaying = false
    const flags = file.motion
    const root = this.object ? motionRoot(this.object) : null
    if (!flags || !root || (!flags.entry && !flags.idle)) return
    this.motion = new PartMotion(root, flags)
    this.motionPlaying = true
    this.motion.pose(0)
  }

  /** Object mode loop: advances the motion clock by real elapsed seconds (a step is capped at 0.1 s). */
  private advanceMotion(now: number): void {
    const m = this.motion
    if (!this.motionPlaying || !m) {
      this.lastMotionTick = null
      return
    }
    const last = this.lastMotionTick
    this.lastMotionTick = now
    if (last === null) return
    this.motionClock += Math.min(0.1, Math.max(0, (now - last) / 1000))
    if (!m.flags.idle && this.motionClock >= m.entryDuration) {
      this.motionClock = m.entryDuration
      this.motionPlaying = false
    }
    m.pose(this.motionClock)
  }

  /** Poses the object-mode object at time `t` for an export frame: part motion and the active animation. */
  private poseObjectAt(t: number): void {
    this.objectTime = t
    this.motion?.pose(t)
    this.objectRuntime?.player?.pose(t) // loops wrap inside the player
  }

  /** Runs `fn` with every part motion at its rest pose (bounds, ground, export), then poses them back. */
  private atRest<T>(fn: () => T): T {
    const motions =
      this.modeValue === 'scene'
        ? [...this.instances.values()].flatMap((e) => (e.motion ? [e.motion] : []))
        : this.motion
          ? [this.motion]
          : []
    // An exploded view without part motion is undone for the call and applied again after it.
    const loose = this.modeValue === 'object' && !this.motion ? this.explode : null
    if (motions.length === 0 && !loose) return fn()
    for (const m of motions) m.restPose()
    loose?.suspend()
    try {
      return fn()
    } finally {
      if (this.modeValue === 'scene') for (const m of motions) m.pose(this.timeValue)
      else this.motion?.pose(this.motionClock)
      loose?.apply()
    }
  }

  /**
   * Keeps the exploded view of `look.explode` in step: object mode spreads the parts of the loaded object (direct
   * children or `userData.part` groups), scene mode the instances. `rebuild` drops the parts captured for a previous object.
   */
  private syncExplode(rebuild = false): void {
    const spec = this.lookValue?.explode
    const active = spec !== undefined && spec.amount > 0
    if (this.modeValue === 'scene') {
      this.explode = null
      if (this.sceneFile) this.applyTime()
      return
    }
    if (rebuild) {
      this.explode = null
      if (this.motion) this.motion.explode = null
    }
    if (!active && !this.explode) return
    if (!this.explode) {
      const root = this.object ? motionRoot(this.object) : null
      if (!root) return
      this.explode = this.atRest(() => new PartExplode(root))
    }
    if (this.motion) this.motion.explode = this.explode
    this.explode.setSpec(active ? spec : null)
    if (this.motion) this.motion.pose(this.motionClock)
    else this.explode.apply()
  }

  /** How many parts an exploded view would move: the parts of the loaded object, or the visible instances in a scene. */
  get explodePartCount(): number {
    if (this.modeValue === 'scene') return [...this.instances.values()].filter((e) => e.root.visible).length
    const root = this.object ? motionRoot(this.object) : null
    return root ? this.atRest(() => explodeParts(root).length) : 0
  }

  /** Scene mode: spreads the instance roots along `look.explode.axis` (after the timeline posed them, so it is a pure function of time). */
  private applyInstanceExplode(): void {
    const spec = this.lookValue?.explode
    if (!spec || !(spec.amount > 0)) return
    const entries = [...this.instances.values()].filter((e) => e.root.visible)
    if (entries.length < 2) return
    const box = new Box3()
    for (const e of entries) box.union(new Box3().setFromObject(e.root))
    const extent = box.isEmpty() ? 0 : box.getSize(new Vector3())[spec.axis]
    const shifts = explodeShifts(entries.map((e) => e.root.position[spec.axis]), extent, spec.amount)
    entries.forEach((e, i) => {
      e.root.position[spec.axis] += shifts[i]!
      e.root.updateMatrixWorld(true)
    })
  }

  /**
   * `[]` restores the mesh's own materials; otherwise `materials[0]` goes on every mesh. The same
   * material key updates uniforms in place (cheap enough for slider drags); a new key builds, swaps and
   * disposes the old one. A later call supersedes an unfinished earlier one. Bump `moduleVersion` when
   * a custom module file changed so it is imported again; omitted, the last version passed is kept.
   */
  applyMaterials(materials: MaterialSpec[], opts?: { moduleVersion?: number }): Promise<MaterialReport> {
    return this.materials.apply(materials, opts)
  }

  /** Validated `params` of the active custom module material; null for presets, errors or none. */
  currentModuleParams(): ParamDef[] | null {
    return this.materials.currentModuleParams()
  }

  applyTransform(t: ObjectFile['transform']): void {
    const obj = this.object
    if (!obj) return
    setTransform(obj, t)
    obj.updateMatrixWorld(true)
  }

  /** `setObject` with the mesh already loaded: deformers, rig/player, active animation, transform, materials. */
  private async updateObject(file: ObjectFile, obj: Object3D, rt: ObjectRuntime, token: number): Promise<MaterialReport> {
    const deformWarnings = deformMeshes(obj, file.deformers, rt.originals)
    const rigKey = JSON.stringify([file.rig, file.animations])
    if (rigKey !== rt.rigKey) {
      const prevActive = rt.player?.active ?? null
      // Back to the rest pose first: loadRig reads GLB rest rotations from the bones.
      rt.player?.dispose()
      rt.player = null
      rt.rigKey = ''
      const { player, problems, rig } = await buildPlayer(file, obj)
      if (token !== this.loadToken || this.disposed || this.objectRuntime !== rt) {
        player?.dispose()
        return { warnings: [], error: null }
      }
      rt.player = player
      rt.rig = rig
      rt.problems = problems
      rt.rigKey = rigKey
      this.syncRigOverlay()
      if (player && prevActive !== null && player.has(prevActive) && file.activeAnimation === rt.fileActive) {
        player.select(prevActive) // same animation: the clock and playing state carry on
        player.pose(this.animClock)
      } else this.startObjectAnimation(file.activeAnimation)
    } else if (file.activeAnimation !== rt.fileActive) {
      this.startObjectAnimation(file.activeAnimation)
    }
    rt.fileActive = file.activeAnimation
    this.applyTransform(file.transform)
    this.lookValue = file.look ? resolveLook(file.look) : null
    this.applyLook()
    this.refreshLookContent()
    if (motionKey(file) !== this.motionKeyValue) this.setupMotion(file)
    this.syncExplode()
    const report = await this.applyMaterials(file.materials)
    return withProblems({ warnings: [...meshWarnings(obj), ...deformWarnings, ...report.warnings, ...this.styles.warnings], error: report.error }, rt.problems)
  }

  private startObjectAnimation(id: string | null): void {
    const player = this.objectRuntime?.player ?? null
    this.animClock = 0
    this.lastAnimTick = null
    if (!player) {
      this.animPlaying = false
      return
    }
    const ok = player.select(id)
    this.animPlaying = ok && id !== null
    player.pose(0)
  }

  /** Object mode loop: advances the animation clock by real elapsed seconds, wrapping at the clip length. */
  private advanceAnimation(now: number): void {
    if (!this.animPlaying) {
      this.lastAnimTick = null
      return
    }
    const last = this.lastAnimTick
    this.lastAnimTick = now
    const player = this.objectRuntime?.player
    const id = player?.active ?? null
    if (!player || id === null || last === null) return
    const length = player.length(id)
    let t = this.animClock + (now - last) / 1000
    if (length > 0 && t >= length) t %= length
    this.animClock = t
    player.pose(t)
  }

  /** Removes and disposes the object-mode object with its player and kept geometries. */
  private disposeCurrentObject(): void {
    const rt = this.objectRuntime
    this.objectRuntime = null
    this.rigOverlay.setRig(null)
    this.refreshRigOverlay()
    this.animPlaying = false
    this.lastAnimTick = null
    this.animClock = 0
    rt?.player?.dispose()
    this.motion = null
    this.motionKeyValue = 'null'
    this.motionPlaying = false
    this.motionClock = 0
    this.lastMotionTick = null
    this.lookShadows.setContent([], 0)
    this.styles.setContent({ roots: [], groundY: 0, bounds: new Box3(), mode: 'object' })
    if (this.object) {
      this.materials.detach()
      this.scene.remove(this.object)
      disposeObject(this.object)
      this.object = null
    }
    if (rt) disposeOriginals(rt.originals)
  }

  // -------------------------------------------------------------------------------------------
  // Scene mode
  // -------------------------------------------------------------------------------------------

  /**
   * Full (re)build of a scene. Instances whose object file text is unchanged keep their loaded mesh;
   * a failed object load gives that instance an error and a grey placeholder box, never a rejection.
   * Leaves object mode. A later call supersedes an unfinished earlier one.
   */
  async setScene(file: SceneFile, scenePath: string, deps: SceneDeps): Promise<SceneReport> {
    const token = ++this.sceneToken
    this.loadToken++ // supersedes an unfinished setObject
    if (deps.modelVersion !== undefined) this.modelVersion = deps.modelVersion
    const sameScene = this.modeValue === 'scene' && this.sceneFile?.id === file.id && this.scenePath === scenePath
    const prev = this.modeValue === 'scene' ? new Map(this.instances) : new Map<string, InstanceEntry>()

    const envPromise = this.prepareEnvironment(file.environment, scenePath, deps)
    const prepared = await Promise.all(
      file.instances.map((inst) => this.prepareInstance(inst, scenePath, deps, prev.get(inst.id))),
    )
    const env = await envPromise

    if (token !== this.sceneToken || this.disposed) {
      for (const p of prepared) if (!p.reused) this.disposeEntry(p.entry)
      if (!env.reused) env.handle?.dispose()
      return { instances: {}, warnings: [] }
    }

    // Commit.
    if (this.modeValue === 'object') this.enterSceneMode()
    const keep = new Set<InstanceEntry>()
    this.instances.clear()
    for (const p of prepared) {
      keep.add(p.entry)
      this.instances.set(p.inst.id, p.entry)
      if (!p.reused) this.instanceGroup.add(p.entry.root)
    }
    for (const e of prev.values()) if (!keep.has(e)) this.disposeEntry(e)

    if (!env.reused) {
      this.env?.handle?.dispose()
      this.env = { key: env.key, handle: env.handle }
    }
    if (this.rigPreset !== file.lighting.preset) this.rebuildRig(file.lighting.preset)

    this.sceneFile = file
    this.scenePath = scenePath
    if (!sameScene) {
      this.isPlaying = false
      this.timeValue = 0
      this.appliedCamera = null
    }
    this.timeValue = this.clampTime(this.timeValue)
    this.lookValue = file.look ? resolveLook(file.look) : null
    this.applyLook()
    this.applyStatic(file)
    this.refreshLookContent()
    if (this.selectedId !== null && !this.instances.has(this.selectedId)) this.selectedId = null
    this.attachGizmo()
    this.applyTime()

    const warnings = [...(env.warning ? [env.warning] : []), ...this.styles.warnings]
    const instances: SceneReport['instances'] = {}
    for (const p of prepared) instances[p.inst.id] = p.report
    return { instances, warnings }
  }

  /**
   * Cheap path for live edits: instance transforms and visibility, lighting (preset and params),
   * environment intensity/background/color/blur, post params, camera projection/fov (and pose when the
   * file's camera pose changed), timeline. Object paths, instance materials and environment kind/hdri
   * need `setScene`.
   */
  updateScene(file: SceneFile): void {
    if (this.modeValue !== 'scene' || !this.sceneFile) return
    this.sceneFile = file
    if (this.rigPreset !== file.lighting.preset) this.rebuildRig(file.lighting.preset)
    this.timeValue = this.clampTime(this.timeValue)
    this.lookValue = file.look ? resolveLook(file.look) : null
    this.applyLook()
    this.applyStatic(file)
    this.applyTime()
  }

  /** Puts the scene at timeline time `t` (seconds): the file values with the evaluated tracks on top. */
  setTime(t: number): void {
    this.timeValue = this.clampTime(Number.isFinite(t) ? t : 0)
    this.applyTime()
    this.emitTime()
  }

  get time(): number {
    return this.timeValue
  }

  get playing(): boolean {
    return this.isPlaying
  }

  /** Advances `time` by real elapsed seconds in the render loop (see `start`). A finished non-looping timeline restarts. */
  play(): void {
    if (this.isPlaying) return
    const file = this.sceneFile
    if (file && !file.timeline.loop && this.timeValue >= file.timeline.duration) this.setTime(0)
    this.isPlaying = true
    this.lastTick = null
    this.emitTime()
  }

  pause(): void {
    if (!this.isPlaying) return
    this.isPlaying = false
    this.lastTick = null
    this.emitTime()
  }

  /** Called on every time change from `setTime`, playback ticks and play/pause (not during exports). */
  onTime(cb: (t: number, playing: boolean) => void): () => void {
    this.timeListeners.add(cb)
    return () => this.timeListeners.delete(cb)
  }

  select(instanceId: string | null): void {
    this.selectedId = instanceId
    this.attachGizmo()
  }

  get selected(): string | null {
    return this.selectedId
  }

  /** Current (possibly animated) transform of an instance root, as file values; null when unknown. */
  instanceTransform(instanceId: string): SceneTransform | null {
    const e = this.instances.get(instanceId)
    if (!e) return null
    return rootTransform(e.root)
  }

  /** Click (≤ 4 px movement, primary button, not on the gizmo) on the canvas: the instance under the pointer, or null. */
  onPick(cb: (instanceId: string | null) => void): () => void {
    this.pickListeners.add(cb)
    return () => this.pickListeners.delete(cb)
  }

  /** Gizmo gestures on the selected instance: `start` on press, `change` while dragging, `end` on release. */
  onGizmo(cb: (e: GizmoEvent) => void): () => void {
    this.gizmoListeners.add(cb)
    return () => this.gizmoListeners.delete(cb)
  }

  setGizmoMode(mode: GizmoMode): void {
    this.gizmo.setMode(mode)
  }

  /** Current orbit camera as scene file values (rounded to 4 decimals). */
  cameraFromView(): SceneCamera {
    const target = this.controls.target.clone()
    const offset = this.camera.position.clone().sub(target)
    if (this.camera === this.orthographic && this.orthographic.zoom !== 1) offset.divideScalar(this.orthographic.zoom)
    const pos = target.clone().add(offset)
    const r = (x: number) => {
      const v = Math.round(x * 1e4) / 1e4
      return v === 0 ? 0 : v
    }
    return {
      projection: this.camera === this.orthographic ? 'orthographic' : 'perspective',
      fov: r(this.perspective.fov),
      position: [r(pos.x), r(pos.y), r(pos.z)],
      target: [r(target.x), r(target.y), r(target.z)],
    }
  }

  // -------------------------------------------------------------------------------------------
  // Camera
  // -------------------------------------------------------------------------------------------

  setCameraPreset(preset: CameraPreset): void {
    const { direction, up } = CAMERA_PRESETS[preset]
    const target = this.controls.target
    const distance = this.camera.position.distanceTo(target)
    this.camera.position.set(direction[0], direction[1], direction[2]).multiplyScalar(distance).add(target)
    this.camera.up.set(up[0], up[1], up[2])
    this.camera.lookAt(target)
    this.syncAfterMove()
  }

  setProjection(p: Projection): void {
    const from = this.camera
    const to = p === 'perspective' ? this.perspective : this.orthographic
    if (from === to) return
    const target = this.controls.target
    const offset = from.position.clone().sub(target)
    // Orbit zoom on the ortho camera changes `zoom`, not distance; fold it back into distance.
    if (from === this.orthographic && from.zoom !== 1) offset.divideScalar(from.zoom)
    to.position.copy(target).add(offset)
    to.up.copy(from.up)
    to.zoom = 1
    to.near = from.near
    to.far = from.far
    to.lookAt(target)
    this.camera = to
    this.controls.object = to
    this.gizmo.camera = to
    this.post.setCamera(to)
    this.syncAfterMove()
  }

  // -------------------------------------------------------------------------------------------
  // Loop and rendering
  // -------------------------------------------------------------------------------------------

  start(): void {
    if (this.running) return
    this.running = true
    this.lastFrame = null
    this.lastTick = null
    this.lastAnimTick = null
    this.rafId = globalThis.requestAnimationFrame(this.tick)
  }

  stop(): void {
    this.running = false
    if (this.rafId !== null) globalThis.cancelAnimationFrame(this.rafId)
    this.rafId = null
    this.lastFrame = null
    this.lastTick = null
    this.lastAnimTick = null
  }

  /** Draws one frame into the canvas synchronously, through the post pipeline when effects are active. */
  renderFrame(): void {
    this.styles.setTime(this.styleTime())
    this.updateLookFrame()
    if (this.exporting) this.post.nextFrame() // export frames come faster than the browser's
    if (this.rigOverlay.visible) this.rigOverlay.update()
    this.post.render()
  }

  // -------------------------------------------------------------------------------------------
  // Look
  // -------------------------------------------------------------------------------------------

  /**
   * CSS colour (`#rrggbb`) of the viewport background when it is a flat colour; null for a transparent,
   * textured or environment background. The app paints it around the canvas while a panel moves.
   */
  get backgroundCss(): string | null {
    const b = this.scene.background
    return b instanceof Color ? `#${b.getHexString()}` : null
  }

  /** Interactive-viewport options in effect. */
  get viewOptions(): ViewOptions {
    const b = this.view.background
    return { ...this.view, background: typeof b === 'object' ? { ...b } : b }
  }

  /**
   * Interactive-viewport options: grid, background (object mode, where the look has no explicit background;
   * `transparent` clears to alpha 0 so the page shows through) and a contact shadow for content without a look.
   * None of them reaches a render or export: during one the grid is hidden and the stage or look background and
   * shadow are used, so render output does not depend on the view. Missing fields keep their value.
   */
  setViewOptions(options: Partial<ViewOptions>): void {
    this.view = { ...this.view, ...options }
    this.applyViewOptions()
  }

  /** What a primary-button drag does: orbit (default), pan or zoom; the other buttons and the wheel keep theirs. */
  setNavigateTool(tool: NavigateTool): void {
    this.navigateTool = tool
    this.controls.mouseButtons.LEFT = NAVIGATE_BUTTON[tool]
  }

  get navigate(): NavigateTool {
    return this.navigateTool
  }

  /**
   * Fits the view to the content along the current view direction: the object (with its flat look shadow) in
   * object mode; the selected instance, or every instance when none is selected, in scene mode.
   */
  frame(): void {
    if (this.modeValue === 'object') {
      this.frameObject()
      return
    }
    const sel = this.selectedId !== null ? this.instances.get(this.selectedId) : undefined
    const roots = sel ? [sel.root] : [...this.instances.values()].filter((e) => e.root.visible).map((e) => e.root)
    const box = this.atRest(() => {
      const b = new Box3()
      for (const r of roots) b.expandByObject(r)
      return b
    })
    this.frameBox(box, this.perspective.fov)
  }

  /** Grid visibility, view background and the no-look contact shadow, for the viewport or (exporting) a render. */
  private applyViewOptions(): void {
    this.syncGrid()
    if (!this.lookValue) this.lookShadows.setMode(this.view.contactShadow && !this.exporting ? 'contact' : 'none')
    this.applyLookBackground()
  }

  /** The grid shows when the view asks for it, outside renders, and never under an illustration look (flat ground). */
  private syncGrid(): void {
    const grid = this.helpers.find((h) => h instanceof GridHelper)
    // Styles bring their own ground; only `source` (and no look) keeps the editor grid.
    const style = this.lookValue ? normalizeStyleId(this.lookValue.style) : null
    if (grid) grid.visible = this.view.grid && !this.exporting && (style === null || style === 'source')
  }

  /** The look in effect (from the file or the last `setLook`), every field resolved; null when none. */
  get look(): Look | null {
    return this.lookValue
  }

  /**
   * Sets the view look: shading style of the meshes' own materials ("illustration" / "plush"; "source"
   * keeps them), the background and the dark tone shade and shadow mix toward ("auto" derives it from
   * the stage or scene background), the key light by azimuth/elevation (optionally following the camera),
   * screen-space outlines and the cast shadow. Missing fields take the defaults; `null` removes the look.
   * The next `setObject`/`setScene`/`updateScene` applies the file's `look` again (files win).
   */
  setLook(look: LookInput | null): void {
    this.lookValue = look ? resolveLook(look) : null
    this.applyLook()
    this.syncExplode()
  }

  /** Report lines of the look's style: no runtime yet (shown as `source`), invalid parameters, runtime warnings. */
  get styleWarnings(): string[] {
    return this.styles.warnings
  }

  /** The style of the look with its parameter values and the look fields in effect; null without a look. */
  get styleInfo(): ResolvedLookStyle | null {
    return this.lookStyle
  }

  /** Test seam: what the style binding has put in the stage. */
  get styleState(): StyleBindingState {
    return this.styles.state
  }

  /** Style quality in the viewport (the quality chip: `low` for draft); renders and exports always use `high`. */
  setStyleQuality(q: StyleQuality): void {
    this.viewQuality = q
    if (!this.exporting) this.styles.setQuality(q)
  }

  get styleQuality(): StyleQuality {
    return this.viewQuality
  }

  /**
   * Compiles the shaders of what is in the stage now (`renderer.compileAsync`) without drawing, so the next render does
   * not stall the page on first use. Best effort: a renderer or backend without it resolves at once.
   */
  async precompile(): Promise<void> {
    try {
      await this.renderer.compileAsync(this.scene, this.camera)
    } catch {
      // The render itself compiles whatever this missed.
    }
  }

  // -------------------------------------------------------------------------------------------
  // Rig overlay
  // -------------------------------------------------------------------------------------------

  /** Shows the skeleton of the loaded object over the content (object mode only; never in a render or export). */
  setRigVisible(visible: boolean): void {
    this.rigVisibleValue = visible
    this.refreshRigOverlay()
  }

  get rigVisible(): boolean {
    return this.rigVisibleValue
  }

  /** Bones of the loaded object with their humanoid slot and status; [] without a rig or in scene mode. */
  get rigTree(): RigTreeNode[] {
    const rig = this.modeValue === 'object' ? this.objectRuntime?.rig : null
    return rig ? rigTree({ root: rig.root, map: rig.map }) : []
  }

  /** Rebuilds the overlay from the loaded object's rig (object mode), or empties it. */
  private syncRigOverlay(): void {
    const rig = this.modeValue === 'object' ? this.objectRuntime?.rig : null
    this.rigOverlay.setRig(rig ? { root: rig.root, map: rig.map } : null)
    this.refreshRigOverlay()
  }

  /** The overlay is composited by the post pipeline only while shown, so it costs nothing (and never reaches an export) otherwise. */
  private refreshRigOverlay(): void {
    const on = this.rigVisibleValue && this.modeValue === 'object' && !this.rigHelpersHidden && this.rigOverlay.boneCount > 0
    this.rigOverlay.setVisible(on)
    this.post.setOverlay(on ? this.rigOverlay.scene : null)
  }

  /** Renders the current view at the preset's size and format (see render/renderImage.ts). */
  renderImage(preset: RenderPreset): Promise<RenderResult> {
    const restore = this.hideEditorHelpers()
    // A playing part motion renders its settled pose (entry done, idle at 0); a paused one (setMotionTime) renders as posed.
    const m = this.modeValue === 'object' && this.motionPlaying ? this.motion : null
    m?.pose(m.entryDuration)
    return renderImage(this.exportHooks(), preset).finally(() => {
      m?.pose(this.motionClock)
      restore()
    })
  }

  /**
   * Renders the scene timeline frame by frame (`round(duration × fps)` frames at `t = i / fps`) to MP4/WebM
   * or, for GIF presets, an animated GIF. Playback and the current time are restored afterwards.
   */
  renderVideo(preset: VideoPreset, opts?: VideoRenderOptions): Promise<VideoResult> {
    let timeline: { duration: number }
    let setTime: (t: number) => void
    if (this.modeValue === 'scene' && this.sceneFile) {
      timeline = this.sceneFile.timeline
      setTime = (t) => this.setTime(t)
    } else if (this.modeValue === 'object' && this.object) {
      timeline = { duration: DEFAULT_OBJECT_VIDEO_SECONDS }
      setTime = (t) => this.poseObjectAt(t)
    } else {
      return Promise.reject(new Error('renderVideo needs an object or a scene; call setObject or setScene first'))
    }
    const source: FrameSource = { ...this.exportHooks(), setTime, turntable: () => this.turntable() }
    const restore = this.hideEditorHelpers()
    const run = preset.container === 'gif' ? encodeGif(source, timeline, preset, opts) : encodeVideo(source, timeline, preset, opts)
    return run.finally(restore)
  }

  /** Orbits the camera about world +Y through the orbit target, from where it is now; `restore` puts it back. */
  private turntable(): TurntableControl {
    const cam = this.camera
    const target = this.controls.target.clone()
    const offset = cam.position.clone().sub(target)
    const saved = { position: cam.position.clone(), quaternion: cam.quaternion.clone(), up: cam.up.clone() }
    const o = new Vector3()
    return {
      set: (degrees) => {
        o.copy(offset).applyAxisAngle(WORLD_UP, MathUtils.degToRad(degrees))
        cam.position.copy(target).add(o)
        cam.up.copy(WORLD_UP)
        cam.lookAt(target)
        cam.updateMatrixWorld()
      },
      restore: () => {
        cam.position.copy(saved.position)
        cam.quaternion.copy(saved.quaternion)
        cam.up.copy(saved.up)
        cam.updateMatrixWorld()
      },
    }
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.renderer.setSize(this.width, this.height, false)
    this.perspective.aspect = this.width / this.height
    this.perspective.updateProjectionMatrix()
    this.updateOrthoFrustum()
  }

  dispose(): void {
    this.stop()
    this.disposed = true
    this.loadToken++
    this.sceneToken++
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    if (this.modeValue === 'scene') this.clearScene()
    this.gizmo.detach()
    this.gizmo.dispose()
    this.scene.remove(this.gizmoHelper)
    this.controls.dispose()
    this.disposeCurrentObject()
    this.styles.dispose()
    this.materials.dispose()
    this.post.dispose()
    this.rigOverlay.dispose()
    this.lookShadows.dispose()
    for (const h of this.helpers) {
      this.scene.remove(h)
      if (h instanceof GridHelper) h.dispose()
      else if (h instanceof DirectionalLight || h instanceof HemisphereLight) h.dispose()
    }
    this.timeListeners.clear()
    this.pickListeners.clear()
    this.gizmoListeners.clear()
    this.renderer.dispose()
  }

  private readonly tick = (): void => {
    if (!this.running) return
    const now = globalThis.performance.now()
    if (this.lastFrame !== null) {
      this.stats.push(now - this.lastFrame)
      if (this.modeValue === 'object') this.objectTime += (now - this.lastFrame) / 1000
    }
    this.lastFrame = now
    if (this.isPlaying) this.advance(now)
    if (this.modeValue === 'object') {
      this.advanceAnimation(now)
      this.advanceMotion(now)
    }
    this.controls.update()
    this.renderFrame()
    if (this.running) this.rafId = globalThis.requestAnimationFrame(this.tick)
  }

  private advance(now: number): void {
    const file = this.sceneFile
    const last = this.lastTick
    this.lastTick = now
    if (!file || last === null) return
    const { duration, loop } = file.timeline
    let t = this.timeValue + (now - last) / 1000
    if (loop) t = wrapTime(t, duration, true)
    else if (t >= duration) {
      t = duration
      this.isPlaying = false
      this.lastTick = null
    }
    this.setTime(t)
  }

  /** Hooks shared by image and video export: post-included frames, loop paused, time restored afterwards. */
  private exportHooks(): RenderHooks {
    return {
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      render: () => this.renderFrame(),
      pause: () => {
        const wasRunning = this.running
        const wasPlaying = this.isPlaying
        const time = this.timeValue
        const anim = { clock: this.animClock, playing: this.animPlaying }
        const motion = { clock: this.motionClock, playing: this.motionPlaying }
        this.stop()
        this.isPlaying = false
        this.exporting = true
        this.styles.setQuality('high')
        this.renderer.setClearAlpha(1)
        this.applyLook() // render background, tones and shadow, independent of the view options
        this.applyViewOptions()
        return () => {
          this.exporting = false
          this.styles.setQuality(this.viewQuality)
          this.applyLook()
          this.applyViewOptions()
          // The video renderers leave the scene (or the object) at the last frame time.
          if (this.modeValue === 'scene') {
            this.timeValue = time
            this.applyTime()
          } else {
            this.animClock = anim.clock
            this.animPlaying = anim.playing
            this.objectRuntime?.player?.pose(anim.clock)
            this.motionClock = motion.clock
            this.motionPlaying = motion.playing
            this.motion?.pose(motion.clock)
          }
          this.isPlaying = wasPlaying
          if (wasRunning) this.start()
        }
      },
      setSupersample: (ss) => {
        const prev = this.renderSupersample
        this.renderSupersample = ss
        this.post.supersample = ss
        return () => {
          this.renderSupersample = prev
          this.post.supersample = prev
        }
      },
      setAspect: (aspect) => {
        const p = this.perspective
        const o = this.orthographic
        const saved = { aspect: p.aspect, left: o.left, right: o.right, top: o.top, bottom: o.bottom }
        p.aspect = aspect
        p.updateProjectionMatrix()
        const halfWidth = ((o.top - o.bottom) / 2) * aspect
        o.left = -halfWidth
        o.right = halfWidth
        o.updateProjectionMatrix()
        return () => {
          p.aspect = saved.aspect
          p.updateProjectionMatrix()
          o.left = saved.left
          o.right = saved.right
          o.top = saved.top
          o.bottom = saved.bottom
          o.updateProjectionMatrix()
        }
      },
    }
  }

  /** Editor helpers (grid, gizmo) are not part of the asset: hidden for the duration of an export. */
  private hideEditorHelpers(): () => void {
    const hidden = [...this.helpers.filter((h) => h instanceof GridHelper), this.gizmoHelper]
    const wasVisible = hidden.map((g) => g.visible)
    const helpersWereHidden = this.rigHelpersHidden
    for (const g of hidden) g.visible = false
    this.rigHelpersHidden = true
    this.refreshRigOverlay()
    return () => {
      hidden.forEach((g, i) => (g.visible = wasVisible[i]!))
      this.rigHelpersHidden = helpersWereHidden
      this.refreshRigOverlay()
    }
  }

  // -------------------------------------------------------------------------------------------
  // Scene internals
  // -------------------------------------------------------------------------------------------

  private async prepareInstance(
    inst: SceneInstance,
    scenePath: string,
    deps: SceneDeps,
    prev: InstanceEntry | undefined,
  ): Promise<PreparedInstance> {
    const path = resolveInstancePath(scenePath, inst.object)
    let objectFile: ObjectFile | null = null
    let error: string | null = null
    try {
      objectFile = await deps.loadObject(path)
    } catch (err) {
      error = instanceLoadError(err, path)
    }

    if (objectFile) {
      const text = objectFileText(objectFile)
      const materials = inst.materials ?? objectFile.materials
      const modelVersion = this.modelVersion
      const sameModel = objectFile.mesh.kind !== 'model' || prev?.modelVersion === modelVersion
      if (prev && prev.binder && prev.path === path && prev.text === text && sameModel) {
        const report = await prev.binder.apply(materials)
        const problems = [...prev.problems, ...instanceAnimationProblems(inst, prev)]
        return {
          inst,
          entry: prev,
          reused: true,
          report: withProblems({ warnings: [...prev.warnings, ...report.warnings], error: report.error }, problems),
        }
      }
      const baseUrl = deps.objectBaseUrl(path)
      let content: Object3D | null = null
      try {
        content = wrapInZeeRoot(await loadMesh(objectFile.mesh, baseUrl, { modelVersion, adapt: objectFile.adapt }))
      } catch (err) {
        error = err instanceof Error ? err.message : String(err)
      }
      if (content) {
        const entry = this.makeEntry(inst.id, path, content)
        entry.text = text
        entry.modelVersion = modelVersion
        entry.objectMaterials = objectFile.materials
        entry.warnings = [...meshWarnings(content), ...deformMeshes(content, objectFile.deformers, entry.originals)]
        const { player, problems } = await buildPlayer(objectFile, content)
        entry.player = player
        entry.problems = problems
        entry.activeAnimation = objectFile.activeAnimation
        entry.animationIds = objectFile.animations.map((a) => a.id)
        setTransform(entry.inner, objectFile.transform)
        const partsRoot = objectFile.motion?.idle ? motionRoot(content) : null
        if (partsRoot) entry.motion = new PartMotion(partsRoot, { entry: false, idle: true })
        enableShadows(content)
        const binder = new MaterialBinder({ builtinBaseUrl: this.builtinBaseUrl, look: this.lookUniforms })
        binder.setOwnRestyle(this.styles.ownRestyle)
        binder.attach(content, baseUrl)
        entry.binder = binder
        const report = await binder.apply(materials)
        return {
          inst,
          entry,
          reused: false,
          report: withProblems(
            { warnings: [...entry.warnings, ...report.warnings], error: report.error },
            [...problems, ...instanceAnimationProblems(inst, entry)],
          ),
        }
      }
    }

    const content = placeholderBox()
    enableShadows(content)
    const entry = this.makeEntry(inst.id, path, content)
    entry.error = error
    return { inst, entry, reused: false, report: { warnings: [], error } }
  }

  private makeEntry(id: string, path: string, content: Object3D): InstanceEntry {
    const root = new Group()
    root.name = `instance:${id}`
    root.userData.zeeInstanceId = id
    const inner = new Group()
    inner.name = '__zee_object_transform'
    root.add(inner)
    inner.add(content)
    return {
      id,
      path,
      root,
      inner,
      content,
      binder: null,
      text: null,
      objectMaterials: [],
      error: null,
      warnings: [],
      player: null,
      problems: [],
      activeAnimation: null,
      animationIds: [],
      originals: new Map(),
      modelVersion: 0,
      motion: null,
    }
  }

  private disposeEntry(e: InstanceEntry): void {
    if (this.gizmo.object === e.root) {
      this.gizmo.detach()
      this.gizmoHelper.visible = false
    }
    e.binder?.dispose()
    e.player?.dispose()
    e.player = null
    e.root.removeFromParent()
    disposeObject(e.content)
    disposeOriginals(e.originals)
  }

  private async prepareEnvironment(spec: SceneEnvironment, scenePath: string, deps: SceneDeps): Promise<PreparedEnvironment> {
    const hdriPath = spec.kind === 'hdri' && spec.hdri ? resolveSceneAsset(scenePath, spec.hdri) : null
    const key = `${environmentKey(spec)}|${hdriPath ?? ''}`
    if (this.modeValue === 'scene' && this.env && this.env.key === key) {
      return { key, handle: this.env.handle, reused: true, warning: null }
    }
    try {
      const handle = await buildEnvironment(this.renderer, spec, (ref) => {
        const path = resolveSceneAsset(scenePath, ref)
        const name = path.split('/').pop() ?? path
        return new URL(encodeURIComponent(name), deps.objectBaseUrl(path)).href
      })
      return { key, handle, reused: false, warning: null }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { key, handle: null, reused: false, warning: `Environment failed: ${message}` }
    }
  }

  private rebuildRig(preset: LightingPresetId): void {
    this.disposeRig()
    const rig = buildLightRig(preset, { intensity: 1, rotation: 0 })
    rig.traverse((node) => {
      if (node instanceof Light) node.userData.zeeBaseIntensity = node.intensity
    })
    this.rig = rig
    this.rigPreset = preset
    this.scene.add(rig)
    this.syncLights()
  }

  private disposeRig(): void {
    if (!this.rig) return
    this.rig.traverse((node) => {
      if (node instanceof Light) node.dispose()
    })
    this.rig.removeFromParent()
    this.rig = null
    this.rigPreset = null
    this.syncLights()
  }

  private enterSceneMode(): void {
    this.disposeCurrentObject()
    this.modeValue = 'scene'
    this.syncLights()
  }

  /** Removes all scene content and restores the object-mode look (default lights, background, fov). */
  private clearScene(): void {
    for (const e of this.instances.values()) this.disposeEntry(e)
    this.instances.clear()
    this.disposeRig()
    this.env?.handle?.dispose()
    this.env = null
    this.post.setEffects([])
    this.gizmo.detach()
    this.gizmoHelper.visible = false
    this.selectedId = null
    this.draggingId = null
    this.controls.enabled = true
    this.sceneFile = null
    this.scenePath = ''
    this.appliedCamera = null
    this.isPlaying = false
    this.timeValue = 0
    this.styles.setSceneEnvironment(null)
    this.scene.environmentIntensity = 1
    this.scene.background = this.defaultBackground
    this.scene.backgroundBlurriness = 0
    this.lookShadows.setContent([], 0)
    this.styles.setContent({ roots: [], groundY: 0, bounds: new Box3(), mode: 'object' })
    this.perspective.fov = FOV
    this.syncAfterMove()
    this.modeValue = 'object'
    this.syncLights()
  }

  /** Non-animated file values: visibility, environment background, post, camera projection/fov/pose. */
  private applyStatic(file: SceneFile): void {
    for (const inst of file.instances) {
      const e = this.instances.get(inst.id)
      if (e) e.root.visible = inst.visible
    }
    const env = file.environment
    const texture = this.env?.handle?.texture ?? null
    this.styles.setSceneEnvironment(texture)
    if (env.background === 'transparent') this.scene.background = null
    else if (env.background === 'environment' && texture) this.scene.background = texture
    else this.scene.background = this.sceneBackground.set(env.color)
    this.scene.backgroundBlurriness = env.blur
    this.applyLookBackground()
    this.post.setEffects(file.post.effects)
    this.applyFileCamera(file.camera)
  }

  private applyFileCamera(cam: SceneCamera): void {
    const projectionChanged = (this.camera === this.orthographic ? 'orthographic' : 'perspective') !== cam.projection
    if (projectionChanged) this.setProjection(cam.projection)
    this.perspective.fov = cam.fov
    const pose = JSON.stringify([cam.position, cam.target])
    if (pose !== this.appliedCamera) {
      this.appliedCamera = pose
      for (const c of [this.perspective, this.orthographic]) {
        c.near = 0.01
        c.far = 1000
      }
      this.controls.target.set(cam.target[0], cam.target[1], cam.target[2])
      this.camera.position.set(cam.position[0], cam.position[1], cam.position[2])
      this.camera.up.copy(WORLD_UP)
      this.camera.zoom = 1
      this.camera.lookAt(this.controls.target)
    }
    this.syncAfterMove()
  }

  /** Applies the timeline at `timeValue` on top of the file's rest pose. */
  private applyTime(): void {
    const file = this.sceneFile
    if (!file || this.modeValue !== 'scene') return
    const state = animatedState(file, this.timeValue)
    for (const [id, t] of state.instances) {
      if (id === this.draggingId) continue // the gizmo owns the dragged root until the gesture ends
      const e = this.instances.get(id)
      if (!e) continue
      setTransform(e.root, t)
      e.root.updateMatrixWorld(true)
    }
    this.applyInstanceExplode()
    // Part idles of instances follow the scene time.
    for (const e of this.instances.values()) e.motion?.pose(this.timeValue)
    // Characters: every instance clip is posed from the scene time (pure function of t, RF5).
    for (const inst of file.instances) {
      const e = this.instances.get(inst.id)
      const player = e?.player
      if (!e || !player) continue
      const a = instanceAnimation(inst.animation, e)
      const id = a && player.has(a.id) ? a.id : null
      player.select(id)
      if (a && id !== null) player.pose(this.timeValue, a.offset, a.speed)
    }
    if (this.rig) {
      this.rig.rotation.y = MathUtils.degToRad(state.lighting.rotation)
      this.rig.traverse((node) => {
        if (node instanceof Light && typeof node.userData.zeeBaseIntensity === 'number') {
          node.intensity = node.userData.zeeBaseIntensity * state.lighting.intensity
        }
      })
    }
    this.scene.environmentIntensity = state.environmentIntensity
    if (state.camera) {
      const { position, target, fov } = state.camera
      this.controls.target.set(target[0], target[1], target[2])
      this.camera.position.set(position[0], position[1], position[2])
      this.camera.lookAt(this.controls.target)
      this.perspective.fov = fov
      this.perspective.updateProjectionMatrix()
      this.updateOrthoFrustum()
    }
  }

  private clampTime(t: number): number {
    const file = this.sceneFile
    if (!file) return Math.max(0, t)
    const { duration, loop } = file.timeline
    if (t >= 0 && t <= duration) return t
    return wrapTime(t, duration, loop)
  }

  private emitTime(): void {
    if (this.exporting) return
    for (const cb of this.timeListeners) cb(this.timeValue, this.isPlaying)
  }

  // -------------------------------------------------------------------------------------------
  // Selection, picking, gizmo
  // -------------------------------------------------------------------------------------------

  private attachGizmo(): void {
    const e = this.selectedId !== null && this.modeValue === 'scene' ? this.instances.get(this.selectedId) : undefined
    if (e) {
      if (this.gizmo.object !== e.root) this.gizmo.attach(e.root)
      this.gizmoHelper.visible = true
    } else {
      this.gizmo.detach()
      this.gizmoHelper.visible = false
    }
  }

  private emitGizmo(phase: GizmoEvent['phase']): void {
    const id = this.draggingId
    if (id === null) return
    const e = this.instances.get(id)
    if (!e) return
    const event: GizmoEvent = { instanceId: id, transform: rootTransform(e.root), phase }
    for (const cb of this.gizmoListeners) cb(event)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.gizmoGesture = false
    this.pointerDown = e.button === 0 ? { x: e.clientX, y: e.clientY } : null
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    const down = this.pointerDown
    this.pointerDown = null
    if (!down || e.button !== 0 || this.gizmoGesture || this.modeValue !== 'scene') return
    if (!isClick(down, { x: e.clientX, y: e.clientY })) return
    const id = this.pick(e.clientX, e.clientY)
    for (const cb of this.pickListeners) cb(id)
  }

  private pick(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const roots = [...this.instances.values()].filter((e) => e.root.visible).map((e) => e.root)
    for (const hit of this.raycaster.intersectObjects(roots, true)) {
      let node: Object3D | null = hit.object
      let hidden = false
      while (node && typeof node.userData.zeeInstanceId !== 'string') {
        if (!node.visible) hidden = true
        node = node.parent
      }
      if (node && !hidden) return node.userData.zeeInstanceId as string
    }
    return null
  }

  // -------------------------------------------------------------------------------------------
  // Look internals
  // -------------------------------------------------------------------------------------------

  /** Background of the look in effect: the style's (params, look field or default), else 'auto'. */
  private effectiveBackground(): Look['background'] {
    return this.lookStyle?.effective.background ?? this.lookValue?.background ?? 'auto'
  }

  /** Background the look shades against: the look's color, else the scene's or stage's own background. */
  private lookBaseColor(): string {
    const bg = this.effectiveBackground()
    if (this.lookValue && bg !== 'auto') return bg.color
    if (this.modeValue === 'scene' && this.sceneFile) return this.sceneFile.environment.color
    const view = this.view.background
    if (!this.exporting && view === 'light') return VIEW_LIGHT_BACKGROUND
    if (!this.exporting && typeof view === 'object') return view.color
    return `#${this.defaultBackground.getHexString()}`
  }

  /** Stage time styles animate with: the scene timeline, or the object clock. */
  private styleTime(): number {
    return this.modeValue === 'scene' ? this.timeValue : this.objectTime
  }

  /**
   * Light visibility and the shadow map: a style rig replaces the default lights (object mode) and the scene's
   * lighting rig; the shadow map is on when the rig or the style casts.
   */
  private syncLights(): void {
    const replaced = this.styles.replacesSceneLights
    for (const l of this.defaultLights) l.visible = this.modeValue === 'object' && !replaced
    if (this.rig) this.rig.visible = !replaced
    const rigCasts = this.rigPreset !== null && !replaced && LIGHTING_PRESETS[this.rigPreset].lights.some((l) => l.castShadow === true)
    this.renderer.shadowMap.enabled = rigCasts || this.styles.castsShadow
  }

  /** Everything of the look except the per-frame values and the background (see `applyLookBackground`). */
  private applyLook(): void {
    const look = this.lookValue
    this.syncGrid()
    if (!look) {
      this.lookStyle = null
      this.styles.apply(null, null)
      this.post.setOutline(null)
      const tones = illustrationTones(this.lookBaseColor(), autoDarkTone(this.lookBaseColor()))
      this.lookShadows.setColors(tones.shadow, tones.dark)
      this.lookShadows.setMode(this.view.contactShadow && !this.exporting ? 'contact' : 'none')
      this.sun.position.copy(SUN_POSITION)
      this.applyLookBackground()
      this.syncLights()
      return
    }
    const style = resolveLookStyle(look)
    this.lookStyle = style
    const eff = style.effective
    const color = this.lookBaseColor()
    const dark = eff.background === 'auto' ? autoDarkTone(color) : eff.background.dark
    const tones = illustrationTones(color, dark)
    ;(this.lookUniforms.hue.value as Color).setRGB(...tones.hue)
    ;(this.lookUniforms.dark.value as Color).setRGB(...tones.dark)
    // The style's ground replaces the stage's own look shadow (kept for content without a look).
    this.lookShadows.setColors(tones.shadow, tones.dark)
    this.lookShadows.setMode('none')
    this.post.setOutline(eff.outline.enabled ? { width: eff.outline.width, crease: eff.outline.crease, color: eff.outline.color } : null)
    const env: StyleEnv = { effective: eff, background: { color, dark, auto: eff.background === 'auto' } }
    this.styles.apply(look, env)
    this.applyLookBackground()
    this.syncLights()
  }

  /**
   * An explicit look background (or a style that draws its own) replaces the stage or scene background color (not a
   * transparent one).
   */
  private applyLookBackground(): void {
    const look = this.lookValue
    const bg = this.effectiveBackground()
    const explicit = look && bg !== 'auto' ? bg.color : look && this.styles.hasBackground ? this.lookBaseColor() : null
    if (this.modeValue === 'object') {
      const view = this.exporting ? 'default' : this.view.background
      let clearAlpha = 1
      if (explicit) this.scene.background = this.lookBackground.set(explicit)
      else if (view === 'default') this.scene.background = this.defaultBackground
      else if (view === 'transparent') {
        this.scene.background = null
        clearAlpha = 0
      } else this.scene.background = this.viewBackgroundColor.set(view === 'light' ? VIEW_LIGHT_BACKGROUND : view.color)
      if (!this.exporting) this.renderer.setClearAlpha(clearAlpha)
    } else if (explicit && this.sceneFile?.environment.background === 'color') {
      this.scene.background = this.lookBackground.set(explicit)
    }
  }

  /** Outline ids and shadow casters for what is shown; object mode shadows fall on the object's lowest point. */
  private refreshLookContent(): void {
    this.atRest(() => this.refreshLookContentAtRest())
  }

  private refreshLookContentAtRest(): void {
    if (this.modeValue === 'scene') {
      const roots = [...this.instances.values()].map((e) => e.content)
      assignOutlineIds(roots)
      this.lookShadows.setContent(roots, 0)
      this.instanceGroup.updateMatrixWorld(true)
      const bounds = new Box3()
      for (const e of this.instances.values()) if (e.root.visible) bounds.expandByObject(e.content)
      this.styles.setContent({ roots, groundY: 0, bounds, mode: 'scene' })
      return
    }
    const obj = this.object
    if (!obj) {
      this.lookShadows.setContent([], 0)
      this.styles.setContent({ roots: [], groundY: 0, bounds: new Box3(), mode: 'object' })
      return
    }
    assignOutlineIds([obj])
    obj.updateMatrixWorld(true)
    const box = new Box3().setFromObject(obj)
    const groundY = box.isEmpty() ? 0 : box.min.y
    this.lookShadows.setContent([obj], groundY)
    this.styles.setContent({ roots: [obj], groundY, bounds: box, mode: 'object' })
  }

  /** Fresh object load: an illustration look starts from the true isometric orthographic camera. */
  private applyLookCamera(): void {
    if (this.lookValue?.style === 'illustration') {
      if (this.camera !== this.orthographic) {
        this.setProjection('orthographic')
        this.lookAutoOrtho = true
      }
      const target = this.controls.target
      const distance = Math.max(this.camera.position.distanceTo(target), 1e-3)
      const d = isoDirection()
      this.camera.position.set(d[0], d[1], d[2]).multiplyScalar(distance).add(target)
      this.camera.up.copy(WORLD_UP)
      this.camera.lookAt(target)
    } else if (this.lookAutoOrtho) {
      this.lookAutoOrtho = false
      if (this.camera === this.orthographic) this.setProjection('perspective')
    }
  }

  /** Per frame: pixel size for screen-space widths, the key light (following the camera), the flat shadow. */
  private updateLookFrame(): void {
    const u = this.lookUniforms
    const size = this.renderer.getDrawingBufferSize(new Vector2())
    u.pixelScale.value = this.renderer.getPixelRatio() * this.renderSupersample
    const cam = this.camera
    const px =
      cam === this.orthographic
        ? pixelWorldSize({ ortho: true, top: cam.top, bottom: cam.bottom, zoom: cam.zoom }, size.y)
        : pixelWorldSize({ ortho: false, fov: this.perspective.fov }, size.y)
    u.ortho.value = cam === this.orthographic ? 1 : 0
    u.px0.value = px.px0
    u.pxK.value = px.pxK
    const look = this.lookValue
    if (!look) return
    const offset = cam.position.clone().sub(this.controls.target)
    const cameraAzimuth = azimuthOf(offset.x, offset.z)
    const l = lightDirection(this.lookStyle?.effective.light ?? look.light, cameraAzimuth)
    ;(u.lightDir.value as Vector3).set(l[0], l[1], l[2])
    this.sun.position.set(l[0], l[1], l[2]).multiplyScalar(SUN_POSITION.length())
    this.lookShadows.setLight(l)
    this.scene.updateMatrixWorld()
    this.styles.frame({
      camera: cam,
      keyDirection: l,
      cameraAzimuth,
      time: this.styleTime(),
      // renderImage/renderVideo clear the background for transparent output; the object view's transparent option too.
      transparent: this.scene.background === null && this.renderer.getClearAlpha() < 1,
      width: size.x,
      height: size.y,
      pixelScale: this.renderer.getPixelRatio() * this.renderSupersample,
    })
  }

  // -------------------------------------------------------------------------------------------
  // Framing
  // -------------------------------------------------------------------------------------------

  /**
   * Points the camera at the bounding sphere of the object (at rest, with its exploded view when `look.explode` is
   * active) and, with a flat look shadow, of its cast shadow too, keeping the view direction, with ~20 % margin.
   */
  private frameObject(): void {
    const obj = this.object
    if (!obj) return
    const box = this.atRest(() => {
      this.explode?.apply() // at rest the parts are assembled; the frame is of the spread ones
      return new Box3().setFromObject(obj)
    })
    if (box.isEmpty()) return
    const eff = this.lookValue ? (this.lookStyle?.effective ?? resolveLookStyle(this.lookValue).effective) : undefined
    if (eff && eff.shadow === 'flat') {
      const view = this.camera.position.clone().sub(this.controls.target)
      const l = lightDirection(eff.light, view.lengthSq() > 1e-12 ? azimuthOf(view.x, view.z) : undefined)
      const b = boundsWithShadow(box.min.toArray(), box.max.toArray(), l, box.min.y)
      box.min.fromArray(b.min)
      box.max.fromArray(b.max)
    }
    this.frameBox(box, FOV)
  }

  /** Points the camera at the bounding sphere of `box` along the current view direction, with ~20 % margin. */
  private frameBox(box: Box3, fov: number): void {
    if (box.isEmpty()) return
    const sphere = box.getBoundingSphere(new Sphere())
    const radius = Math.max(sphere.radius, 1e-3)
    const halfFov = MathUtils.degToRad(fov / 2)
    const distance = (radius * FRAME_MARGIN) / Math.sin(halfFov)

    const dir = this.camera.position.clone().sub(this.controls.target)
    if (dir.lengthSq() < 1e-12) {
      const iso = CAMERA_PRESETS.iso.direction
      dir.set(iso[0], iso[1], iso[2])
    }
    dir.normalize()

    this.controls.target.copy(sphere.center)
    this.camera.position.copy(sphere.center).addScaledVector(dir, distance)
    this.camera.zoom = 1
    for (const cam of [this.perspective, this.orthographic]) {
      cam.near = Math.max(distance / 1000, 1e-4)
      cam.far = distance * 100
    }
    this.camera.lookAt(sphere.center)
    this.syncAfterMove()
  }

  private updateOrthoFrustum(): void {
    const distance = this.camera.position.distanceTo(this.controls.target)
    // Same framing as the perspective camera (FOV in object mode; the scene's fov in scene mode).
    const halfHeight = distance * Math.tan(MathUtils.degToRad(this.perspective.fov / 2))
    const halfWidth = halfHeight * (this.width / this.height)
    const o = this.orthographic
    o.left = -halfWidth
    o.right = halfWidth
    o.top = halfHeight
    o.bottom = -halfHeight
    o.updateProjectionMatrix()
  }

  private syncAfterMove(): void {
    this.perspective.updateProjectionMatrix()
    this.updateOrthoFrustum()
    this.controls.update()
  }
}

/** An instance `animation` (or the object's activeAnimation) naming none of the object's animations. */
function instanceAnimationProblems(inst: SceneInstance, e: InstanceEntry): string[] {
  const a = instanceAnimation(inst.animation, e)
  if (!a || e.animationIds.includes(a.id)) return []
  return [`Animation "${a.id}" is not one of the object's animations`]
}

function rootTransform(root: Object3D): SceneTransform {
  return toSceneTransform(
    [root.position.x, root.position.y, root.position.z],
    [root.rotation.x, root.rotation.y, root.rotation.z],
    [root.scale.x, root.scale.y, root.scale.z],
  )
}
