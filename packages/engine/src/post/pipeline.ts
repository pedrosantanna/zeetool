import type { Camera, Scene } from 'three'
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
export function buildPostGraph(scenePass: PassNodeLike, effects: PostEffect[], uniforms: Uniforms[]) {
  const sceneTex = scenePass.getTextureNode()
  const pixelIndex = effects.findIndex((e) => e.kind === 'pixelate')
  let color: any = sceneTex
  if (pixelIndex >= 0) {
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
  private outline: OutlineSettings | null = null
  private readonly outlineUniforms: OutlineUniforms = createOutlineUniforms()
  private rebuilds = 0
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
    return this.effects.length > 0 || this.outline !== null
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
    this.camera = camera
    if (this.scenePass) this.scenePass.camera = camera
    if (this.idPass) this.idPass.camera = camera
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
    if (this.outline) {
      const size = drawingBufferSize(this.renderer)
      writeOutlineSettings(this.outlineUniforms, this.outline, this.renderer.getPixelRatio(), this.supersample)
      writeOutlineFrame(this.outlineUniforms, this.camera, size.x, size.y)
    }
    if (this.active && this.pipeline) this.pipeline.render()
    else this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    this.teardown()
    this.outline = null
    this.effects = []
    this.kinds = ''
    this.uniforms = []
  }

  private teardown(): void {
    this.pipeline?.dispose()
    this.scenePass?.dispose()
    this.idPass?.dispose()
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
    const color = buildPostGraph(this.scenePass, this.effects, this.uniforms)
    if (this.outline) {
      // Ink goes over the output-transformed (sRGB) image like the reference, then FXAA smooths the lines.
      this.idPass = createOutlineIdPass(this.scene, this.camera)
      const out = fxaa(outlineComposite(renderOutput(color), this.idPass, this.outlineUniforms))
      this.pipeline = new RenderPipeline(this.renderer, out)
      this.pipeline.outputColorTransform = false
    } else {
      this.pipeline = new RenderPipeline(this.renderer, color)
    }
  }
}
