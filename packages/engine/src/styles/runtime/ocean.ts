// `ocean`: the objects keep their authored materials, lit by the sun (`light:key`, which also places the sun in the
// sky) and a hemisphere sky fill. A water plane `extent`× the content size sits at the waterline: procedural waves
// (a sum of directional swells plus fine noise chop, all in the stage time), sun glint, and a fresnel blend of the
// water colour with a mirror reflection (three's `reflector`, rendered at `reflectionResolution`) over the analytic
// sky, so transparent frames still reflect a sky. The far edge fades into the horizon colour of the sky background.
// Water shading follows three.js `WaterMesh` (MIT); its normal-map texture is replaced by procedural waves.
import { Box3, CircleGeometry, Color, DoubleSide, Group, Mesh, type Object3D, PlaneGeometry, Sphere, Vector2, Vector3 } from 'three'
import {
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  length,
  max,
  mix,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  reflect,
  reflector,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  acesFilmicToneMapping,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { valueNoise2 } from './shared/noise.js'
import { StyleLightRig } from './shared/softLight.js'
import { StyleUniforms } from './shared/uniforms.js'
import { skyColor, type SkyUniforms } from './ocean/sky.js'
import { registerStyle } from './registry.js'
import type { AnyNode, StyleFactory } from './types.js'
import type { StyleParamValues } from '../params.js'

type N = AnyNode

/** Swells: direction (radians), wavelength (× wave scale), steepness. Long swells first. */
const SWELLS: readonly [number, number, number][] = [
  [0.0, 1.0, 0.22],
  [0.62, 0.63, 0.18],
  [-0.85, 0.45, 0.15],
  [2.2, 0.31, 0.11],
  [-2.5, 0.21, 0.09],
  [1.25, 0.14, 0.07],
  [-0.35, 0.093, 0.05],
  [2.85, 0.061, 0.035],
]

/** Height offset of the sea at stage time `t` (the bob): a pure function of time. */
export function oceanBob(t: number, values: StyleParamValues, contentHeight: number): number {
  if (values['material.bob'] === false) return 0
  const period = Math.max(Number(values['material.bobPeriod'] ?? 4), 0.05)
  const amount = Number(values['material.bobAmount'] ?? 0.025)
  return Math.sin((2 * Math.PI * t) / period) * amount * contentHeight
}

export const createOceanStyle: StyleFactory = (ctx) => {
  const u = new StyleUniforms(ctx.def.params, ctx.params)
  const f = (id: string): N => u.float(id)
  const c = (id: string): N => u.color(id)
  const t: N = ctx.frame.time
  const rig = new StyleLightRig(ctx.def.lights ?? [], ctx.params, ctx.quality)
  const sunDir: N = uniform(new Vector3(0, 0.2, -1).normalize())
  const size: N = uniform(1) // content radius (world)
  const half: N = uniform(40) // half size of the water plane (world)
  const centre: N = uniform(new Vector2()) // content centre on the water plane (world xz)
  const sky: SkyUniforms = {
    sun: sunDir,
    turbidity: f('background.turbidity'),
    rayleigh: f('background.rayleigh'),
    mieCoefficient: f('background.mieCoefficient'),
    mieG: f('background.mieG'),
    cloudCoverage: f('background.cloudCoverage'),
    cloudDensity: f('background.cloudDensity'),
    cloudElevation: f('background.cloudElevation'),
    cloudSpeed: f('background.cloudSpeed'),
    brightness: f('background.skyBrightness'),
    sunDisc: f('background.sunDisc'),
    time: t,
  }
  // The background sphere's local position is the view direction (exact per pixel after normalisation).
  const backgroundNode = vec4(skyColor(positionLocal, sky), 1)

  // ---- water ----------------------------------------------------------------------------------
  const waveLength = size.mul(f('material.waveScale')).max(1e-3)
  const slopeAt = (p: N): N => {
    let slope: N = vec2(0, 0)
    for (const [angle, len, steep] of SWELLS) {
      const d = vec2(Math.cos(angle), Math.sin(angle))
      const k = float((2 * Math.PI) / len).div(waveLength) // world wavenumber
      const omega = k.mul(9.8).sqrt().mul(f('material.waveSpeed'))
      const phase = dot(p, d).mul(k).sub(omega.mul(t))
      slope = slope.add(d.mul(cos(phase).mul(steep)))
    }
    // Fine chop: finite-difference gradient of drifting value noise (two octaves).
    const chop = (scale: number, amp: number, drift: [number, number]): N => {
      const q = p.div(waveLength).mul(scale).add(vec2(drift[0], drift[1]).mul(t).mul(f('material.waveSpeed')))
      const e = 0.05
      const n0 = valueNoise2(q)
      const gx = valueNoise2(q.add(vec2(e, 0))).sub(n0)
      const gy = valueNoise2(q.add(vec2(0, e))).sub(n0)
      return vec2(gx, gy).div(e).mul(amp)
    }
    // Patchy swell amplitude breaks the regularity of the sum.
    const patch = valueNoise2(p.div(waveLength).mul(0.35).add(vec2(0.11, 0.07).mul(t).mul(f('material.waveSpeed')))).mul(0.9).add(0.55)
    return slope.mul(patch).add(chop(14, 0.022, [0.6, 0.35])).add(chop(31, 0.012, [-0.45, 0.7]))
  }

  const buildWater = (mirror: boolean) => {
    const m = new MeshBasicNodeMaterial()
    m.side = DoubleSide
    const toEye = cameraPosition.sub(positionWorld)
    const dist = length(toEye)
    const eye = normalize(toEye)
    // Ripples flatten with distance so the far sea does not alias.
    const strength = f('material.waveHeight').div(dist.div(waveLength.mul(15)).add(1))
    const s = slopeAt(positionWorld.xz)
    const n: N = normalize(vec3(s.x.mul(strength).negate(), 1, s.y.mul(strength).negate()))
    const sun: N = normalize(sunDir)
    const sunUp = smoothstep(-0.03, 0.06, sun.y)
    const sunColor = c('light:key.color').mul(f('light:key.on'))
    const spec = pow(max(dot(eye, normalize(reflect(sun.negate(), n))), 0), f('material.specPower')).mul(sunColor).mul(f('material.specIntensity')).mul(sunUp)
    const diffuse = max(dot(sun, n), 0).mul(sunColor).mul(0.5).mul(sunUp)
    const r = reflect(eye.negate(), n)
    let reflection: N = skyColor(vec3(r.x, r.y.abs().max(0.001), r.z), sky)
    let mirrorNode: (N & { target: Mesh; reflector: { resolutionScale: number }; dispose(): void }) | null = null
    if (mirror) {
      const node: N = reflector({ resolutionScale: Number(ctx.params['material.reflectionResolution'] ?? 0.5), bounces: false })
      const distortion = n.xz.mul(f('material.distortion')).mul(0.006).mul(size.mul(6).div(dist).min(3))
      node.uvNode = node.uvNode.add(distortion)
      reflection = mix(reflection, node.rgb, clamp(node.a, 0, 1))
      mirrorNode = node
    }
    const theta = max(dot(eye, n), 0)
    const f0 = f('material.reflectivity')
    const reflectance = pow(float(1).sub(theta), 5).mul(float(1).sub(f0)).add(f0)
    // Body colour: light scattered up from inside the water, tinted by the sky it sits under, lit by the sun. This
    // is what a steep (high camera) view mostly sees, so it carries the colour and the ripple light/dark.
    const sunH = normalize(vec2(sun.x, sun.z).add(vec2(1e-4, 0)))
    const slopeLight = clamp(dot(vec2(n.x, n.z), sunH).mul(f('material.waveShading')).mul(4).add(1), 0.35, 1.9)
    const water = c('material.waterColor')
    const body = mix(water, water.mul(reflection.mul(6).min(2)), f('material.skyTint'))
      .mul(f('material.scatter'))
      .mul(theta.mul(0.5).add(0.5))
      .mul(sunColor.mul(sunUp).mul(0.35).add(0.65))
      .mul(slopeLight)
    const sheen = pow(max(dot(eye, normalize(reflect(sun.negate(), n))), 0), f('material.specPower').mul(0.15).max(2)).mul(sunColor).mul(f('material.sheen')).mul(sunUp)
    const albedo = mix(diffuse.mul(0.3).mul(water).add(body), reflection.add(spec), reflectance).add(sheen)
    // Aerial haze toward the horizon, and the plane's far edge fades into the sky's horizon colour.
    const horizon = skyColor(vec3(eye.x.negate(), 0.001, eye.z.negate()), sky)
    const fade = smoothstep(0.1, 1, dist.div(half)).mul(0.15).add(smoothstep(0.55, 0.95, dist.div(half)).mul(0.75))
    m.colorNode = mix(albedo, horizon, clamp(fade, 0, 1))
    // Transparent frames keep a patch of sea around the content (full to 0.6 content radii, gone by 1.4) and clear
    // alpha beyond it, like the other styles' shadow-catcher grounds; opaque frames draw the whole sea.
    const around = length(positionWorld.xz.sub(centre)).div(size)
    m.opacityNode = mix(float(1), float(1).sub(smoothstep(0.6, 1.4, around)), ctx.frame.transparent)
    m.transparent = true
    m.userData.zeePreset = 'ocean'
    return { material: m, mirror: mirrorNode }
  }

  const water = new Mesh(new PlaneGeometry(1, 1), new MeshBasicNodeMaterial())
  ;(water.material as MeshBasicNodeMaterial).dispose()
  water.name = '__zee_style_water'
  water.rotation.x = -Math.PI / 2
  water.userData.zeeHelper = true
  water.userData.noShadow = true
  water.raycast = () => {}
  // Soft dark blob on the water under each root (contact and reflection hint); follows the bob with the water.
  const contactColor: N = uniform(new Color())
  const contactStrength: N = uniform(0.55)
  const contactMaterial = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  contactMaterial.colorNode = contactColor
  contactMaterial.opacityNode = pow(float(1).sub(smoothstep(0, 1, length(uv().sub(0.5)).mul(2))), 1.6).mul(contactStrength)
  const contactGeometry = new CircleGeometry(1, 48)
  const contacts = new Group()
  contacts.name = '__zee_ocean_contacts'
  const ground = new Group()
  ground.name = '__zee_style_ground'
  ground.userData.zeeHelper = true
  ground.add(water, contacts)
  let roots: Object3D[] = []
  const layoutContacts = () => {
    for (const m of [...contacts.children]) m.removeFromParent()
    const sizeK = Number(params['shadow.size'] ?? 1)
    for (const r of roots) {
      const box = new Box3().setFromObject(r)
      if (box.isEmpty()) continue
      const sz = box.getSize(new Vector3())
      const sphere = box.getBoundingSphere(new Sphere())
      const m = new Mesh(contactGeometry, contactMaterial)
      m.name = '__zee_ocean_contact'
      m.rotation.x = -Math.PI / 2
      m.renderOrder = 1
      m.raycast = () => {}
      m.userData.zeeHelper = true
      m.scale.setScalar(Math.max(Math.max(sz.x, sz.z) * 0.62 * sizeK, sphere.radius * 0.3, 1e-3))
      m.position.set(sphere.center.x, 0, sphere.center.z)
      contacts.add(m)
    }
  }
  const builds = new Map<string, ReturnType<typeof buildWater>>()
  let mode = ''
  const setMode = (next: string) => {
    if (next === mode) return
    mode = next
    let b = builds.get(next)
    if (!b) {
      b = buildWater(next === 'mirror')
      builds.set(next, b)
    }
    for (const other of builds.values()) if (other.mirror) other.mirror.target.removeFromParent()
    if (b.mirror) water.add(b.mirror.target)
    water.material = b.material
  }

  let params = ctx.params
  let base = { x: 0, y: 0, z: 0, height: 1, radius: 1 }
  let time = 0
  const place = () => {
    const extent = Number(params['material.extent'] ?? 40)
    const span = base.radius * 2 * extent
    water.scale.set(span, span, 1)
    half.value = span / 2
    size.value = base.radius
    const y = base.y + Number(params['material.waterline'] ?? 0.12) * base.height + oceanBob(time, params, base.height)
    water.position.set(base.x, y, base.z)
    ;(centre.value as Vector2).set(base.x, base.z)
    contacts.position.y = y + 0.002 * base.radius
    contacts.visible = params['shadow.type'] !== 'none'
    ground.updateMatrixWorld(true)
  }
  const apply = (next: StyleParamValues) => {
    const prevSize = params['shadow.size']
    params = next
    u.write(next)
    rig.update(next)
    setMode(next['material.reflection'] === 'sky' ? 'sky' : 'mirror')
    ;(contactColor.value as Color).set(String(next['shadow.color'] ?? '#03141b'))
    contactStrength.value = Number(next['shadow.strength'] ?? 0.9)
    if (next['shadow.size'] !== prevSize) layoutContacts()
    const scale = Number(next['material.reflectionResolution'] ?? 0.5)
    for (const b of builds.values()) if (b.mirror) b.mirror.reflector.resolutionScale = scale
    place()
  }
  apply(ctx.params)

  const blooms: { dispose(): void }[] = []
  return {
    materialFor: () => null,
    lights: rig.objects,
    ground,
    backgroundNode,
    post: ({ color }) => {
      const b = bloom(color, f('post:bloom.strength'), f('post:bloom.radius'), f('post:bloom.threshold'))
      blooms.push(b as unknown as { dispose(): void })
      const lin = color.rgb.add(b.rgb.mul(f('post:bloom.on')))
      return vec4((acesFilmicToneMapping as N)(lin, f('post:tone.exposure')), color.a)
    },
    update: (next) => apply(next),
    setTime: (tt) => {
      time = tt
      place()
    },
    setQuality: (q) => rig.setQuality(q),
    attach: (content) => {
      rig.fit(content)
      const b = content.bounds
      if (!b.isEmpty()) {
        const sz = b.getSize(new Vector3())
        const mid = b.getCenter(new Vector3())
        base = { x: mid.x, y: content.groundY, z: mid.z, height: Math.max(sz.y, 1e-3), radius: Math.max(sz.length() / 2, 0.25) }
      }
      roots = content.roots
      layoutContacts()
      place()
    },
    frame: (fr) => {
      rig.frame(fr)
      ;(sunDir.value as Vector3).set(fr.keyDirection[0], fr.keyDirection[1], fr.keyDirection[2])
      if (fr.time !== time) {
        time = fr.time
        place()
      }
    },
    dispose: () => {
      rig.dispose()
      for (const b of builds.values()) {
        b.material.dispose()
        b.mirror?.target.removeFromParent()
        b.mirror?.dispose()
      }
      builds.clear()
      water.geometry.dispose()
      contactGeometry.dispose()
      contactMaterial.dispose()
      ground.removeFromParent()
      for (const b of blooms) b.dispose()
      blooms.length = 0
    },
  }
}

registerStyle('ocean', createOceanStyle)
