import { type Camera, OrthographicCamera, PerspectiveCamera, type Scene, Vector2 } from 'three'
import {
  RenderPipeline,
  type WebGPURenderer,
} from 'three/webgpu'
import {
  float,
  floor,
  renderOutput,
  length,
  luminance,
  mix,
  pass,
  screenCoordinate,
  screenSize,
  smoothstep,
  screenUV,
  uniform,
  vec3,
  vec4,
} from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { film } from 'three/addons/tsl/display/FilmNode.js'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import {
  createOutlineIdPass,
  createOutlineUniforms,
  drawingBufferSize,
  outlineComposite,
  type OutlineSettings,
  type OutlineUniforms,
  writeOutlineFrame,
  writeOutlineSettings,
} from './outline.js'
import type { PostEffect } from '../schema/scene.js'
import type { PostInput, StyleFrameUniforms } from '../styles/runtime/types.js'

// TSL's generics are too strict for numeric uniforms mixed into float math; the graph is checked at build time.
type Uniforms = Record<string, any>
type PassNodeLike = any

/** Numeric parameters of an effect, in the order they become uniforms. */
function paramsOf(effect: PostEffect): Record<string, number> {
  const { kind: _kind, ...rest } = effect
  return rest
}

/**
 * Builds the post-processing output node. Effects apply in list order on a running color node.
 * `pixelate` is not chained: it changes where the scene is sampled (snapped to a size x size pixel
 * grid), so the first pixelate in the list replaces the scene source for the whole chain, i.e. effects
 * listed before it also operate on the pixelated image. (`pixelationPass` from the addons renders the
 * scene a second time at low resolution; sampling the existing scene pass avoids that.)
 */
export function buildPostGraph(scenePass: PassNodeLike, effects: PostEffect[], uniforms: Uniforms[], styleColor: any = null) {
  const sceneTex = scenePass.getTextureNode()
  const pixelIndex = effects.findIndex((e) => e.kind === 'pixelate')
  // A style post stage replaces the scene source; `pixelate` then has no texture to resample and is skipped.
  let color: any = styleColor ?? sceneTex
  if (pixelIndex >= 0 && styleColor === null) {
    const size = uniforms[pixelIndex]!.size!
    const snapped = floor(screenCoordinate.div(size)).mul(size).add(size.mul(0.5))
    color = sceneTex.sample(snapped.div(screenSize))
  }
  effects.forEach((effect, i) => {
    const u = uniforms[i]!
    switch (effect.kind) {
      case 'bloom':
        color = color.add(bloom(color, u.strength!, u.radius!, u.threshold!))
        break
      case 'vignette': {
        const d = length(screenUV.sub(0.5)).mul(2)
        const edge = smoothstep(float(1).sub(u.softness!), 1, d)
        color = vec4(color.rgb.mul(float(1).sub(u.amount!.mul(edge))), color.a)
        break
      }
      case 'colorGrade': {
        const exposed = color.rgb.mul(float(2).pow(u.exposure!))
        const contrasted = exposed.sub(0.5).mul(u.contrast!).add(0.5)
        const lum = luminance(contrasted)
        const graded = mix(vec3(lum), contrasted, u.saturation!).max(0)
        color = vec4(graded, color.a)
        break
      }
      case 'pixelate':
        break
      case 'grain':
        color = film(color, u.amount!)
        break
    }
  })
  return color
}

/** Per-frame uniforms of the style post stage and screen-space style materials (see `StyleFrameUniforms`). */
export function createStyleFrameUniforms(): StyleFrameUniforms {
  return {
    resolution: uniform(new Vector2(1, 1)),
    pixelScale: uniform(1),
    dpr: uniform(1),
    supersample: uniform(1),
    transparent: uniform(0),
    time: uniform(0),
    near: uniform(0.1),
    far: uniform(100),
    ortho: uniform(0),
  } as unknown as StyleFrameUniforms
}

/** A style's post stage: builds the node that replaces the scene colour, before the scene effects and the outline. */
export type StylePostBuilder = (input: PostInput) => any

/**
 * Post-processing for the stage. With no effects it renders straight to the canvas; with effects it
 * renders the scene through a `RenderPipeline` (three 0.187 name; `PostProcessing` is a deprecated
 * alias since r183). Uniforms exist per effect index and parameter, so changing a value never
 * rebuilds; the graph is rebuilt only when the sequence of kinds changes.
 */
export class PostPipeline {
  private effects: PostEffect[] = []
  private kinds = ''
  private uniforms: Uniforms[] = []
  private pipeline: RenderPipeline | null = null
  private scenePass: PassNodeLike | null = null
  private idPass: PassNodeLike | null = null
  /** Editor overlay (rig bones) drawn over the final image in the same output pass; null when off. */
  private overlay: Scene | null = null
  private overlayPass: PassNodeLike | null = null
  private outline: OutlineSettings | null = null
  private readonly outlineUniforms: OutlineUniforms = createOutlineUniforms()
  private rebuilds = 0
  private stylePost: StylePostBuilder | null = null
  /** Shared per-frame uniforms of the style post stage (written on every `render`). */
  readonly styleFrame: StyleFrameUniforms = createStyleFrameUniforms()
  /** Render supersample (renderImage); the outline width scales with it and the pixel ratio. */
  supersample = 1

  constructor(
    private readonly renderer: WebGPURenderer,
    private readonly scene: Scene,
    private camera: Camera,
  ) {}

  /** Test-only: number of times the node graph has been built. */
  get rebuildCount(): number {
    return this.rebuilds
  }

  /** Test-only: current value of the uniform for `effects[index][param]`. */
  uniformValue(index: number, param: string): number | undefined {
    return this.uniforms[index]?.[param]?.value
  }

  get active(): boolean {
    return this.effects.length > 0 || this.outline !== null || this.stylePost !== null || this.overlay !== null
  }

  /** Test seam: an id/normal pass exists (outlines on, or the style post stage read `ids`). */
  get hasIdPass(): boolean {
    return this.idPass !== null
  }

  /** Test seam: a style post stage is set. */
  get hasStylePost(): boolean {
    return this.stylePost !== null
  }

  /**
   * The style post stage (between the scene pass and the effects), or null. Every call rebuilds the graph, so call it
   * when the style changes or asks for a rebuild, not on parameter changes (those are uniforms).
   */
  setStylePost(builder: StylePostBuilder | null): void {
    if (builder === null && this.stylePost === null) return
    this.stylePost = builder
    this.rebuild()
  }

  /**
   * An overlay scene (display-space colours, depth test off) composited over the final image inside the single output
   * pass, after the style post, effects and outlines; null removes it. A second render to the canvas cannot keep the
   * first (the canvas is redrawn from an output target), so overlays live in the graph. Rebuilds only on toggle.
   */
  setOverlay(scene: Scene | null): void {
    if (scene === this.overlay) return
    this.overlay = scene
    this.rebuild()
  }

  /** Current outline settings; null when outlines are off. */
  get outlineSettings(): OutlineSettings | null {
    return this.outline
  }

  /** Test-only: the outline uniforms. */
  get outlineUniformValues(): OutlineUniforms {
    return this.outlineUniforms
  }

  setCamera(camera: Camera): void {
    const changed = camera !== this.camera
    this.camera = camera
    // The style post reads the camera at build time (AO, DOF): rebuild it for another camera object.
    if (changed && this.stylePost && this.active) {
      this.rebuild()
      return
    }
    if (this.scenePass) this.scenePass.camera = camera
    if (this.idPass) this.idPass.camera = camera
    if (this.overlayPass) this.overlayPass.camera = camera
  }

  /**
   * Screen-space outlines (post/outline.ts) after the effects, then FXAA. Turning them on or off rebuilds
   * the graph; width, crease and color are uniforms.
   */
  setOutline(settings: OutlineSettings | null): void {
    const was = this.outline !== null
    this.outline = settings ? { ...settings } : null
    if (was !== (settings !== null)) this.rebuild()
  }

  setEffects(effects: PostEffect[]): void {
    this.effects = effects.map((e) => ({ ...e }))
    const kinds = effects.map((e) => e.kind).join(',')
    if (kinds !== this.kinds) {
      this.kinds = kinds
      this.rebuild()
    }
    effects.forEach((e, i) => {
      const u = this.uniforms[i]
      if (!u) return
      for (const [k, v] of Object.entries(paramsOf(e))) if (u[k]) u[k].value = v
    })
  }

  /**
   * Starts a new node frame. Pass nodes render once per node frame, and three advances the frame only in its own
   * animation loop, so export loops that draw several frames within one browser frame call this before each one;
   * otherwise every exported frame would reuse the first frame's passes (outlines, effects).
   */
  nextFrame(): void {
    // three 0.187 keeps the NodeFrame on the private `_nodes` manager; there is no public way to advance it.
    const nodes = (this.renderer as unknown as { _nodes?: { nodeFrame?: { update(): void } } })._nodes
    nodes?.nodeFrame?.update()
  }

  render(): void {
    this.writeStyleFrame()
    if (this.outline) {
      const size = drawingBufferSize(this.renderer)
      writeOutlineSettings(this.outlineUniforms, this.outline, this.renderer.getPixelRatio(), this.supersample)
      writeOutlineFrame(this.outlineUniforms, this.camera, size.x, size.y)
    }
    if (this.active && this.pipeline) this.pipeline.render()
    else this.renderer.render(this.scene, this.camera)
  }

  /** Resolution, pixel scale and camera values of `styleFrame` (time and transparency are the Stage's). */
  writeStyleFrame(): void {
    const f = this.styleFrame
    const size = this.renderer.getDrawingBufferSize(new Vector2())
    ;(f.resolution.value as Vector2).copy(size)
    const dpr = this.renderer.getPixelRatio()
    f.dpr.value = dpr
    f.supersample.value = this.supersample
    f.pixelScale.value = dpr * this.supersample
    const cam = this.camera
    if (cam instanceof OrthographicCamera || cam instanceof PerspectiveCamera) {
      f.near.value = cam.near
      f.far.value = cam.far
      f.ortho.value = cam instanceof OrthographicCamera ? 1 : 0
    }
  }

  dispose(): void {
    this.teardown()
    this.stylePost = null
    this.overlay = null
    this.outline = null
    this.effects = []
    this.kinds = ''
    this.uniforms = []
  }

  private teardown(): void {
    this.pipeline?.dispose()
    this.scenePass?.dispose()
    this.idPass?.dispose()
    this.overlayPass?.dispose()
    this.overlayPass = null
    this.pipeline = null
    this.scenePass = null
    this.idPass = null
  }

  private rebuild(): void {
    this.teardown()
    this.uniforms = this.effects.map((e) => {
      const u: Uniforms = {}
      for (const [k, v] of Object.entries(paramsOf(e))) u[k] = uniform(v)
      return u
    })
    if (!this.active) return
    this.rebuilds++
    this.scenePass = pass(this.scene, this.camera)
    const ids = () => (this.idPass ??= createOutlineIdPass(this.scene, this.camera))
    let styleColor: any = null
    if (this.stylePost) {
      const scenePass = this.scenePass
      const input: PostInput = {
        color: scenePass.getTextureNode(),
        scenePass,
        depth: scenePass.getTextureNode('depth'),
        get ids() {
          return ids().getTextureNode('output')
        },
        get idsDepth() {
          return ids().getTextureNode('depth')
        },
        frame: this.styleFrame,
        camera: this.camera,
      }
      styleColor = this.stylePost(input)
    }
    const color = buildPostGraph(this.scenePass, this.effects, this.uniforms, styleColor)
    let out: any = color
    let transformed = false
    if (this.outline) {
      // Ink goes over the output-transformed (sRGB) image like the reference, then FXAA smooths the lines.
      const idPass = ids()
      out = fxaa(outlineComposite(renderOutput(color), idPass, this.outlineUniforms))
      transformed = true
    }
    if (this.overlay) {
      if (!transformed) out = renderOutput(out)
      const overlayPass: PassNodeLike = pass(this.overlay, this.camera)
      // The pass clears with the renderer's clear colour; the overlay needs a transparent one.
      const before = overlayPass.updateBefore.bind(overlayPass)
      overlayPass.updateBefore = (frame: unknown) => {
        const alpha = this.renderer.getClearAlpha()
        this.renderer.setClearAlpha(0)
        before(frame)
        this.renderer.setClearAlpha(alpha)
      }
      this.overlayPass = overlayPass
      const o = overlayPass.getTextureNode()
      out = vec4(mix(out.rgb, o.rgb, o.a), (out.a as any).max(o.a))
      transformed = true
    }
    this.pipeline = new RenderPipeline(this.renderer, out)
    if (transformed) this.pipeline.outputColorTransform = false
  }
}
