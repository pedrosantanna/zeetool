// Shared style helpers: the sized DOF addon, PostInput.camera, the GroundShadow opacity hook and soft-mode fade, and
// the StyleLightRig shadow scale (lowpoly keeps its wider frustum through it).
import { Box3, DirectionalLight, Group, PerspectiveCamera, Scene, SpotLight, Texture, Vector3 } from 'three'
import { texture, uniform } from 'three/tsl'
import { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { createStyleFrameUniforms, PostPipeline } from '../src/post/pipeline.js'
import { resolveLook } from '../src/schema/look.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { resolveLookStyle, STYLE_CATALOG } from '../src/styles/catalog.js'
import { resolveStyleParams } from '../src/styles/params.js'
import '../src/styles/runtime/index.js'
import { getStyleFactory } from '../src/styles/runtime/registry.js'
import { sizedDof } from '../src/styles/runtime/shared/dof.js'
import { GroundShadow } from '../src/styles/runtime/shared/groundShadow.js'
import { StyleLightRig } from '../src/styles/runtime/shared/softLight.js'
import type { PostInput, StyleContent, StyleContext } from '../src/styles/runtime/types.js'

function content(radius = 1): StyleContent {
  const bounds = new Box3(new Vector3(-radius, 0, -radius), new Vector3(radius, radius * 2, radius))
  return { roots: [new Group()], groundY: 0, bounds, mode: 'object' }
}

const valuesOf = (id: 'clay' | 'lowpoly') => resolveStyleParams(STYLE_CATALOG[id], resolveLook({ style: id })).values

describe('sizedDof', () => {
  const make = (size: () => { width: number; height: number }) => sizedDof(texture(new Texture()), uniform(0), uniform(5), uniform(1), uniform(1), size)

  it('sizes its internal targets from the given drawing buffer, not from the input texture', () => {
    const d = make(() => ({ width: 640, height: 360 }))
    d.setSize(1, 1) // what updateBefore asks for on the first one-shot frame (a 1×1 image)
    expect(d._compositeRT.width).toBe(640)
    expect(d._compositeRT.height).toBe(360)
    expect(d._blur64RT.width).toBe(320)
    d.dispose()
  })

  it('follows the buffer when it changes and falls back to the asked size while it is not real yet', () => {
    const size = { width: 1, height: 1 }
    const d = make(() => size)
    d.setSize(200, 100)
    expect(d._compositeRT.width).toBe(200)
    size.width = 800
    size.height = 600
    d.setSize(1, 1)
    expect(d._compositeRT.width).toBe(800)
    expect(d._compositeRT.height).toBe(600)
    d.dispose()
  })
})

describe('PostInput.camera', () => {
  it('carries the frame camera and rebuilds the style post when the camera object changes', () => {
    const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
    const cam = new PerspectiveCamera()
    const post = new PostPipeline(new WebGPURenderer({ canvas }), new Scene(), cam)
    const inputs: PostInput[] = []
    post.setStylePost((input) => (inputs.push(input), input.color))
    expect(inputs).toHaveLength(1)
    expect(inputs[0]!.camera).toBe(cam)
    const other = new PerspectiveCamera()
    post.setCamera(other)
    expect(inputs).toHaveLength(2)
    expect(inputs[1]!.camera).toBe(other)
    post.setCamera(other)
    expect(inputs).toHaveLength(2)
  })
})

/** Every node reachable through aNode/bNode (the operands of a mul chain). */
function operands(root: unknown): Set<unknown> {
  const seen = new Set<unknown>()
  const walk = (n: any): void => {
    if (!n || typeof n !== 'object' || seen.has(n)) return
    seen.add(n)
    walk(n.aNode)
    walk(n.bNode)
  }
  walk(root)
  return seen
}

describe('GroundShadow', () => {
  const catcher = (g: GroundShadow) => (g as unknown as { catcherMaterial: { opacityNode: unknown } }).catcherMaterial

  it('multiplies the catcher alpha by the opacity node and drops it again with null', () => {
    const g = new GroundShadow()
    const extra = uniform(0.25)
    g.setOpacityNode(extra)
    expect(operands(catcher(g).opacityNode).has(extra)).toBe(true)
    g.setOpacityNode(null)
    expect(operands(catcher(g).opacityNode).has(extra)).toBe(false)
    g.dispose()
  })

  it('derives the soft fade from the shadow camera: inside at the centre, outside past the frustum edge', () => {
    const rig = new StyleLightRig(STYLE_CATALOG.clay.lights ?? [], valuesOf('clay'))
    const scene = new Scene()
    scene.add(...rig.objects)
    const g = new GroundShadow()
    scene.add(g.object)
    g.setMode('soft')
    const c = content()
    rig.fit(c)
    g.setContent(c)
    g.update()
    const key = g.fadeLight(0) as DirectionalLight
    expect(key).toBeTruthy()
    const mid = g.shadowNdc(0, new Vector3(0, 0, 0))
    expect(Math.max(Math.abs(mid.x), Math.abs(mid.y))).toBeLessThan(0.7)
    const far = g.shadowNdc(0, new Vector3(8, 0, 8))
    expect(Math.max(Math.abs(far.x), Math.abs(far.y))).toBeGreaterThan(1)
    // NDC ±1 is exactly the shadow camera's own bounds: a ground point at the camera's right bound maps to x = ±1.
    const cam = key.shadow.camera
    const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize()
    const centre = new Vector3(0, 0, 0)
    // project the target onto the camera's right axis to find the ground point on the right edge
    const edge = centre.clone().addScaledVector(right, cam.right)
    const ndcEdge = g.shadowNdc(0, edge)
    expect(Math.abs(ndcEdge.x)).toBeCloseTo(1, 1)
    g.dispose()
    rig.dispose()
  })

  it('fades a spot radially and ignores lights that do not cast', () => {
    const g = new GroundShadow()
    const scene = new Scene()
    const spot = new SpotLight()
    spot.position.set(0, 4, 0)
    spot.castShadow = true
    scene.add(spot, spot.target, g.object)
    g.setMode('soft')
    g.update()
    expect(g.fadeLight(0)).toBe(spot)
    spot.castShadow = false
    g.update()
    expect(g.fadeLight(0)).toBeNull()
    g.dispose()
  })
})

describe('StyleLightRig shadow scale', () => {
  const key = (rig: StyleLightRig) => (rig.light('key') as DirectionalLight).shadow.camera

  it('defaults to 1.6× the content radius and scales on request', () => {
    const specs = STYLE_CATALOG.clay.lights ?? []
    const a = new StyleLightRig(specs, valuesOf('clay'))
    const b = new StyleLightRig(specs, valuesOf('clay'), 'normal', { shadowScale: 3.2, shadowFarScale: 1.5 })
    const c = content(2)
    a.fit(c)
    b.fit(c)
    expect(key(b).right / key(a).right).toBeCloseTo(2, 5)
    expect(key(b).far / key(a).far).toBeCloseTo(1.5, 5)
    a.dispose()
    b.dispose()
  })

  it('lowpoly keeps its wider frustum: 1.6 × 1.6 radii, far plane × 1.3', () => {
    const def = STYLE_CATALOG.lowpoly
    const look = resolveLook({ style: 'lowpoly' })
    const eff = resolveLookStyle(look).effective
    const ctx: StyleContext = {
      id: 'lowpoly',
      def,
      params: resolveStyleParams(def, look).values,
      look,
      env: { effective: eff, background: { color: '#d9d9d9', dark: '#1a1714', auto: false } },
      uniforms: createLookUniforms(),
      frame: createStyleFrameUniforms(),
      quality: 'normal',
      backend: 'webgl2',
      invalidatePost() {},
      invalidateMaterials() {},
      warn() {},
    }
    const rt = getStyleFactory('lowpoly')!(ctx)
    const c = content(1)
    rt.attach!(c)
    const light = rt.lights.find((l) => l instanceof DirectionalLight && l.castShadow) as DirectionalLight
    const cam = light.shadow.camera
    const plain = new StyleLightRig(def.lights ?? [], valuesOf('lowpoly'))
    plain.fit(c)
    const base = plain.light('key') as DirectionalLight
    expect(cam.right / base.shadow.camera.right).toBeCloseTo(1.6, 5)
    expect(cam.far / base.shadow.camera.far).toBeCloseTo(1.3, 5)
    rt.dispose()
    plain.dispose()
  })
})
