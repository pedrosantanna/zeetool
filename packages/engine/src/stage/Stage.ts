import {
  Box3,
  Color,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  MathUtils,
  Mesh,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Sphere,
  Texture,
  Vector3,
} from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { MaterialSpec } from '../schema/material.js'
import type { ObjectFile } from '../schema/object.js'
import type { MaterialReport } from '../shaders/createMaterial.js'
import type { ParamDef } from '../shaders/params.js'
import { ZEE_HTTP_PREFIX } from '../workspace/protocol.js'
import { CAMERA_PRESETS, type CameraPreset, type Projection } from './cameraPresets.js'
import { type Backend, createRenderer } from './createRenderer.js'
import { FrameStats } from './FrameStats.js'
import { loadMesh } from './loadMesh.js'
import { MaterialBinder } from './materialBinding.js'
import type { RenderPreset } from '../render/presets.js'
import { renderImage, type RenderResult } from '../render/renderImage.js'

export interface StageOptions {
  canvas: HTMLCanvasElement
  /** default 0x1e1e1e */
  background?: number
  /** Absolute URL that `builtin:` texture refs resolve against, ending with `/`. Default: the app's `/__zee/builtin/` route. */
  builtinBaseUrl?: string
}

const FOV = 45
const FRAME_MARGIN = 1.2
const WORLD_UP = new Vector3(0, 1, 0)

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

/** One viewport: renderer, scene, cameras, orbit controls, and the currently shown object. */
export class Stage {
  readonly backend: Backend
  readonly stats = new FrameStats()

  private readonly renderer: WebGPURenderer
  private readonly scene = new Scene()
  private readonly perspective: PerspectiveCamera
  private readonly orthographic: OrthographicCamera
  private camera: PerspectiveCamera | OrthographicCamera
  private readonly controls: OrbitControls
  private readonly helpers: Object3D[] = []
  private object: Object3D | null = null
  private readonly materials: MaterialBinder
  private loadToken = 0
  private width: number
  private height: number
  private running = false
  private rafId: number | null = null
  private lastFrame: number | null = null

  static async create(opts: StageOptions): Promise<Stage> {
    const { renderer, backend } = await createRenderer(opts.canvas)
    return new Stage(opts, renderer, backend)
  }

  private constructor(opts: StageOptions, renderer: WebGPURenderer, backend: Backend) {
    this.renderer = renderer
    this.backend = backend
    this.materials = new MaterialBinder({ builtinBaseUrl: opts.builtinBaseUrl ?? defaultBuiltinBaseUrl() })
    const { canvas } = opts
    this.width = Math.max(1, canvas.clientWidth || canvas.width)
    this.height = Math.max(1, canvas.clientHeight || canvas.height)
    // Cap at 2 so 3x displays do not quadruple the fill cost.
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, 2))
    renderer.setSize(this.width, this.height, false)

    this.scene.background = new Color(opts.background ?? 0x1e1e1e)
    const grid = new GridHelper(10, 10)
    const hemi = new HemisphereLight(0xffffff, 0x444444, 1)
    const sun = new DirectionalLight(0xffffff, 2)
    // 45° elevation: height equals horizontal distance (sqrt(5² + 5²)).
    sun.position.set(5, Math.SQRT2 * 5, 5)
    this.helpers.push(grid, hemi, sun)
    this.scene.add(grid, hemi, sun)

    this.perspective = new PerspectiveCamera(FOV, this.width / this.height, 0.01, 1000)
    this.orthographic = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
    this.camera = this.perspective
    const iso = CAMERA_PRESETS.iso.direction
    this.perspective.position.set(iso[0], iso[1], iso[2]).multiplyScalar(5)
    this.perspective.lookAt(0, 0, 0)

    this.controls = new OrbitControls(this.perspective, canvas)
    this.controls.enableDamping = true
    // Presets like top/bottom set a non-Y `up`; OrbitControls orbits around world Y, so restore it as
    // soon as the user starts orbiting. The view does not jump: the clamped orbit position projects
    // world Y onto the same screen-up the preset used.
    this.controls.addEventListener('start', () => {
      if (!this.camera.up.equals(WORLD_UP)) this.camera.up.copy(WORLD_UP)
    })
    this.controls.update()
  }

  /**
   * Loads the mesh, applies the transform and the materials. Rejects with `MeshLoadError` when the mesh
   * cannot load; material problems never reject, they come back in the report.
   */
  async setObject(file: ObjectFile, baseUrl: string): Promise<MaterialReport> {
    const token = ++this.loadToken
    const next = await loadMesh(file.mesh, baseUrl)
    if (token !== this.loadToken) {
      disposeObject(next)
      return { warnings: [], error: null }
    }
    if (this.object) {
      this.materials.detach()
      this.scene.remove(this.object)
      disposeObject(this.object)
    }
    this.object = next
    this.materials.attach(next, baseUrl)
    this.scene.add(next)
    this.applyTransform(file.transform)
    this.frameObject()
    const report = await this.applyMaterials(file.materials)
    return { warnings: [...meshWarnings(next), ...report.warnings], error: report.error }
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
    obj.position.set(t.position[0], t.position[1], t.position[2])
    obj.rotation.set(
      MathUtils.degToRad(t.rotation[0]),
      MathUtils.degToRad(t.rotation[1]),
      MathUtils.degToRad(t.rotation[2]),
    )
    obj.scale.set(t.scale[0], t.scale[1], t.scale[2])
    obj.updateMatrixWorld(true)
  }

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
    this.syncAfterMove()
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.lastFrame = null
    this.rafId = globalThis.requestAnimationFrame(this.frame)
  }

  stop(): void {
    this.running = false
    if (this.rafId !== null) globalThis.cancelAnimationFrame(this.rafId)
    this.rafId = null
    this.lastFrame = null
  }

  /** Renders the current view at the preset's size and format (see render/renderImage.ts). */
  renderImage(preset: RenderPreset): Promise<RenderResult> {
    // Editor helpers (grid) are not part of the asset: hide them for the duration of the render.
    const grids = this.helpers.filter((h) => h instanceof GridHelper)
    const wasVisible = grids.map((g) => g.visible)
    for (const g of grids) g.visible = false
    const restoreHelpers = () => grids.forEach((g, i) => (g.visible = wasVisible[i]!))
    return renderImage(
      {
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        pause: () => {
          const wasRunning = this.running
          this.stop()
          return () => {
            if (wasRunning) this.start()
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
      },
      preset,
    ).finally(restoreHelpers)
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
    this.loadToken++
    this.controls.dispose()
    this.materials.dispose()
    if (this.object) {
      this.scene.remove(this.object)
      disposeObject(this.object)
      this.object = null
    }
    for (const h of this.helpers) {
      this.scene.remove(h)
      if (h instanceof GridHelper) h.dispose()
      else if (h instanceof DirectionalLight || h instanceof HemisphereLight) h.dispose()
    }
    this.renderer.dispose()
  }

  private readonly frame = (): void => {
    if (!this.running) return
    const now = globalThis.performance.now()
    if (this.lastFrame !== null) this.stats.push(now - this.lastFrame)
    this.lastFrame = now
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    if (this.running) this.rafId = globalThis.requestAnimationFrame(this.frame)
  }

  /** Points the camera at the object's bounding sphere, keeping the view direction, with ~20 % margin. */
  private frameObject(): void {
    if (!this.object) return
    const box = new Box3().setFromObject(this.object)
    if (box.isEmpty()) return
    const sphere = box.getBoundingSphere(new Sphere())
    const radius = Math.max(sphere.radius, 1e-3)
    const halfFov = MathUtils.degToRad(FOV / 2)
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
    const halfHeight = distance * Math.tan(MathUtils.degToRad(FOV / 2))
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
