// Soft studio post chain shared by the `clay`, `vinyl` and `subsurface` styles: crease softening (bevel look on hard
// edges), GTAO contact occlusion, bloom, depth of field, vignette and grain. Each pass exists only when its `on`
// parameter is set and the quality allows it (switching rebuilds through `invalidatePost`); every value is a uniform.
// GTAO, bloom and DOF are three's addons (MIT).
import { type Camera, PerspectiveCamera, Vector3 } from 'three'
import { abs, dot, float, floor, Fn, length, max, mix, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js'
import type { StyleParamValues } from '../../params.js'
import { grainNoise } from '../shared/noise.js'
import type { TrackedUniforms } from '../subsurface/shading.js'
import type { AnyNode, PostInput, StyleFrame, StyleQuality } from '../types.js'

type N = AnyNode

const AO_QUALITY: Record<StyleQuality, { scale: number; samples: number }> = {
  low: { scale: 0.5, samples: 8 },
  normal: { scale: 0.5, samples: 12 },
  high: { scale: 1, samples: 16 },
}

export class SoftPost {
  private aoNode: N = null
  private disposables: { dispose(): void }[] = []
  private camera: Camera | null = null
  private readonly focus = uniform(5)
  private key = ''
  private readonly center = new Vector3(0, 0.5, 0)
  private readonly size: [number, number] = [0, 0]

  constructor(
    private readonly u: TrackedUniforms,
    private quality: StyleQuality,
    private readonly invalidate: () => void,
  ) {}

  private on(params: StyleParamValues, id: string): boolean {
    return this.u.has(id) && params[id] === true
  }

  /** Which passes exist for these values and quality (a change means a rebuild). */
  structure(params: StyleParamValues): string {
    return [
      this.on(params, 'post:bevel.on'),
      this.on(params, 'post:ao.on'),
      this.on(params, 'post:bloom.on'),
      this.on(params, 'post:dof.on') && this.quality !== 'low',
    ].join()
  }

  /** Call on every parameter change: rebuilds the post graph when a pass is switched on or off. */
  update(params: StyleParamValues): void {
    this.u.mark('post:bevel.on', 'post:ao.on', 'post:bloom.on', 'post:dof.on')
    const k = this.structure(params)
    if (this.key !== '' && k !== this.key) this.invalidate()
    this.key = k
  }

  setQuality(q: StyleQuality, params: StyleParamValues): void {
    this.quality = q
    if (this.aoNode) {
      this.aoNode.resolutionScale = AO_QUALITY[q].scale
      this.aoNode.samples.value = AO_QUALITY[q].samples
    }
    this.update(params)
  }

  /** Content centre (focus target). */
  setCenter(c: Vector3): void {
    this.center.copy(c)
  }

  frame(f: StyleFrame): void {
    this.size[0] = f.width
    this.size[1] = f.height
    const cam = f.camera
    if (this.aoNode && this.camera && cam !== this.camera) this.invalidate()
    const fwd = cam.getWorldDirection(new Vector3())
    const camPos = new Vector3().setFromMatrixPosition(cam.matrixWorld)
    this.focus.value = Math.max(0.05, this.center.clone().sub(camPos).dot(fwd))
  }

  build(input: PostInput, params: StyleParamValues): N {
    this.release()
    this.key = this.structure(params)
    const u = this.u
    const f = input.frame
    const texel = vec2(1, 1).div(f.resolution)
    this.camera = (input.scenePass.camera as Camera) ?? new PerspectiveCamera()
    let color: N = input.color

    // DOF first, straight on the scene pass texture: DOF sizes its targets from its input texture's image in
    // updateBefore, so a converted (render-to-texture) input would still be 1×1 there and collapse the frame.
    if (this.on(params, 'post:dof.on') && this.quality !== 'low') {
      const d: N = dof(input.color, input.scenePass.getViewZNode(), this.focus, u.float('post:dof.range'), u.float('post:dof.amount'))
      // DOF also reads that size before the scene pass is sized on the first frame of a one-shot render (1×1 → the
      // whole frame becomes one colour): size it from the frame's drawing buffer instead.
      const setSize = d.setSize.bind(d)
      d.setSize = (w: number, h: number) => (this.size[0] > 1 ? setSize(this.size[0], this.size[1]) : setSize(w, h))
      this.disposables.push(d)
      // DOF's composite writes alpha 1 everywhere: keep the scene's alpha so transparent renders stay clear around
      // the content.
      color = vec4((d as N).rgb, (input.color as N).a)
    }

    if (this.on(params, 'post:bevel.on')) {
      // Crease softening: where the view normal turns sharply inside one part, blend toward the neighbours across the
      // crease, giving hard edges the soft gradient (and a faint catch-light) of a rounded bevel.
      const ids: N = input.ids
      const src: N = input.color
      const width = u.float('post:bevel.width')
      const amount = u.float('post:bevel.amount')
      const highlight = u.float('post:bevel.highlight')
      const base: N = color
      color = (Fn as N)(() => {
        const a: N = ids.sample(screenUV)
        const r = width.mul(f.pixelScale)
        const sum = vec3(0, 0, 0).toVar()
        const wsum = float(0).toVar()
        const crease = float(0).toVar()
        const dirs = [
          [1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707],
        ]
        for (const ring of [0.5, 1]) {
          for (const [dx, dy] of dirs) {
            const uv = screenUV.add(vec2(dx!, dy!).mul(r.mul(ring)).mul(texel))
            const b: N = ids.sample(uv)
            const same = float(1).sub(smoothstep(0.4, 0.6, abs(a.w.sub(b.w)))).mul(smoothstep(1.4, 1.6, b.w))
            crease.assign(max(crease, float(1).sub(dot(a.xyz, b.xyz)).mul(same)))
            sum.addAssign(src.sample(uv).rgb.mul(same))
            wsum.addAssign(same)
          }
        }
        const amt = smoothstep(0.02, 0.25, crease).mul(amount).mul(smoothstep(1.4, 1.6, a.w))
        const avg = sum.div(max(wsum, 1))
        const soft = mix(base.rgb, avg, amt.mul(smoothstep(0.5, 1, wsum)))
        return vec4(soft.add(amt.mul(highlight)), base.a)
      })()
    }

    if (this.on(params, 'post:ao.on')) {
      const node: N = ao(input.idsDepth, input.ids, this.camera)
      node.resolutionScale = AO_QUALITY[this.quality].scale
      node.samples.value = AO_QUALITY[this.quality].samples
      node.radius = u.float('post:ao.radius')
      node.thickness = u.float('post:ao.thickness')
      node.distanceFallOff = float(1)
      node.scale = float(1)
      this.aoNode = node
      this.disposables.push(node)
      const tex: N = node.getTextureNode()
      // 3×3 box over the AO texture removes the magic-square sampling pattern.
      let occ: N = float(0)
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) occ = occ.add(tex.sample(screenUV.add(vec2(x * 2, y * 2).mul(texel))).r)
      occ = occ.div(9)
      // Content only (outline id ≥ 2): on the large shadow-catcher plane GTAO returns a broad false occlusion; the
      // soft shadow already grounds the objects.
      const content = smoothstep(1.4, 1.6, (input.ids as N).sample(screenUV).w)
      color = vec4(color.rgb.mul(mix(float(1), occ, u.float('post:ao.strength').mul(content))), color.a)
    }

    if (this.on(params, 'post:bloom.on')) {
      const b: N = bloom(color, u.float('post:bloom.strength'), u.float('post:bloom.radius'), u.float('post:bloom.threshold'))
      this.disposables.push(b)
      color = vec4(color.rgb.add(b.rgb), color.a)
    }

    const opaque = float(1).sub(f.transparent)
    if (u.has('post:vignette.amount')) {
      const d = length(screenUV.sub(0.5).mul(vec2(f.resolution.x.div(f.resolution.y), 1))).mul(1.25)
      const v = float(1).sub(u.float('post:vignette.amount').mul(smoothstep(0.35, 1.1, d)).mul(opaque))
      color = vec4(color.rgb.mul(v), color.a)
    }
    if (u.has('post:grain.amount')) {
      const seed = floor(f.time.mul(24)).mul(u.float('post:grain.animated'))
      const g = grainNoise(floor(screenCoordinate.xy.div(f.pixelScale)), seed).mul(u.float('post:grain.amount'))
      color = vec4(color.rgb.add(g.mul(mix(opaque, float(1), color.a))), color.a)
    }
    return color
  }

  private release(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables = []
    this.aoNode = null
  }

  dispose(): void {
    this.release()
  }
}
