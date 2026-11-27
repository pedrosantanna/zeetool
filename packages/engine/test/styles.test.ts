import { Box3, BoxGeometry, Color, DataTexture, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene, SkinnedMesh, Texture } from 'three'
import { color as tslColor, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { PostPipeline } from '../src/post/pipeline.js'
import { LOOK_DEFAULTS, lookSchema, resolveLook } from '../src/schema/look.js'
import { parseObjectFile, serializeObjectFile } from '../src/schema/object.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { compactLook, getStyleDef, resolveLookStyle, STYLE_CATALOG, STYLE_DEFS } from '../src/styles/catalog.js'
import { normalizeStyleId, STYLE_IDS } from '../src/styles/ids.js'
import { checkParamValue, effectiveLook, lightParams, resolveStyleParams, STUB_DEFAULTS, styleParamId, type StyleDef } from '../src/styles/params.js'
import { getStyleFactory, registeredStyles, registerStyle, unregisterStyle } from '../src/styles/runtime/registry.js'
import '../src/styles/runtime/index.js'
import { styleSource } from '../src/styles/runtime/shared/material.js'
import { StyleLightRig } from '../src/styles/runtime/shared/softLight.js'
import { StyleUniforms } from '../src/styles/runtime/shared/uniforms.js'
import type { StyleEnv, StyleFactory } from '../src/styles/runtime/types.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { StyleBinding } from '../src/stage/styleBinding.js'

const PLAN_IDS = ['source', 'illustration', 'lineart', 'sketch', 'grain', 'toon', 'paint', 'drybrush', 'screentone', 'pixel', 'sprite', 'retro', 'dither', 'subsurface', 'vinyl', 'clay', 'felt', 'lowpoly', 'gradient', 'poster', 'riso', 'ink', 'duotone', 'hatch', 'wire', 'hologram', 'nocturne', 'ocean']

describe('style catalog', () => {
  it('has an entry for every style of the plan, with unique valid parameters', () => {
    expect([...STYLE_IDS]).toEqual(PLAN_IDS)
    expect(STYLE_DEFS.map((d) => d.id)).toEqual(PLAN_IDS)
    for (const def of STYLE_DEFS) {
      expect(def.label.length, def.id).toBeGreaterThan(0)
      expect(def.description.length, def.id).toBeGreaterThan(0)
      const ids = def.params.map(styleParamId)
      expect(new Set(ids).size, `${def.id}: duplicate parameter`).toBe(ids.length)
      for (const p of def.params) {
        expect(checkParamValue(p, p.default), `${def.id} ${styleParamId(p)} default`).not.toBeNull()
        expect(lookSchema.safeParse({ style: def.id, params: { [styleParamId(p)]: p.default } }).success, styleParamId(p)).toBe(true)
      }
    }
  })

  it('presets have unique ids and only valid values of parameters the style defines', () => {
    for (const def of STYLE_DEFS) {
      const ids = (def.presets ?? []).map((p) => p.id)
      expect(new Set(ids).size, `${def.id}: duplicate preset`).toBe(ids.length)
      for (const preset of def.presets ?? []) {
        expect(preset.id, def.id).toMatch(/^[a-z][a-z0-9-]*$/)
        expect(preset.label.length, `${def.id}/${preset.id}`).toBeGreaterThan(0)
        expect(preset.description.length, `${def.id}/${preset.id}`).toBeGreaterThan(0)
        expect(Object.keys(preset.params).length, `${def.id}/${preset.id}`).toBeGreaterThan(0)
        for (const [key, value] of Object.entries(preset.params)) {
          const param = def.params.find((p) => styleParamId(p) === key)
          expect(param, `${def.id}/${preset.id}: unknown parameter ${key}`).toBeDefined()
          const checked = checkParamValue(param!, value)
          expect(checked, `${def.id}/${preset.id} ${key}`).not.toBeNull()
          expect(checked!.warning, `${def.id}/${preset.id} ${key}`).toBeUndefined()
          expect(checked!.value, `${def.id}/${preset.id} ${key}`).toBe(value)
        }
      }
    }
  })

  it('illustration exposes shade, k, tint, light, outline, shadow and background', () => {
    const ids = STYLE_CATALOG.illustration.params.map(styleParamId)
    for (const id of ['material.shade', 'material.k', 'material.tint', 'light:key.azimuth', 'light:key.elevation', 'light:key.follow', 'outline.on', 'outline.width', 'outline.crease', 'outline.color', 'shadow.type', 'shadow.strength', 'background.color', 'background.dark']) {
      expect(ids, id).toContain(id)
    }
    expect(STYLE_CATALOG.illustration.params.filter((p) => p.primary).length).toBeGreaterThan(0)
  })

  it('light parameters cover on, colour, intensity, direction, softness and shadow', () => {
    const keys = lightParams({ id: 'key', label: 'Key', kind: 'soft', color: '#ffffff', intensity: 2, azimuth: 10, elevation: 40 }).map(styleParamId)
    expect(keys).toEqual(['light:key.on', 'light:key.color', 'light:key.intensity', 'light:key.azimuth', 'light:key.elevation', 'light:key.follow', 'light:key.softness', 'light:key.shadow'])
    expect(lightParams({ id: 'sky', label: 'Sky', kind: 'hemisphere', color: '#ffffff', intensity: 1 }).map((p) => p.key)).toEqual(['on', 'color', 'intensity', 'groundColor'])
  })
})

describe('look schema: styles and params', () => {
  it('accepts every style id and reads plush as felt', () => {
    for (const id of STYLE_IDS) expect(resolveLook({ style: id }).style).toBe(id)
    expect(resolveLook({ style: 'plush' }).style).toBe('felt')
    expect(normalizeStyleId('plush')).toBe('felt')
    expect(getStyleDef('plush').id).toBe('felt')
    expect(lookSchema.safeParse({ style: 'cartoon' }).success).toBe(false)
    expect(lookSchema.safeParse({ params: { shade: 1 } }).success).toBe(false) // not <group>.<key>
  })

  it('round-trips params through an object file, storing only non-default values', () => {
    const look = { style: 'illustration', params: { 'material.shade': 0.4, 'material.k': 0.36, 'light:key.azimuth': 15 } }
    const obj = parseObjectFile({ version: 3, id: 'box', name: 'Box', mesh: { kind: 'primitive', primitive: 'box' }, look }, 'box.object.json')
    expect(obj.look!.params).toEqual(look.params)
    const text = serializeObjectFile(obj)
    expect(text).not.toContain('material.k') // equal to the default
    const again = parseObjectFile(JSON.parse(text), 'box.object.json')
    expect(again.look!.params).toEqual({ 'material.shade': 0.4, 'light:key.azimuth': 15 })
    expect(serializeObjectFile(again)).toBe(text)
    const legacy = parseObjectFile({ version: 3, id: 'p', name: 'P', mesh: { kind: 'primitive', primitive: 'box' }, look: { style: 'plush' } }, 'p.object.json')
    expect(legacy.look!.style).toBe('felt')
    expect(serializeObjectFile(legacy)).not.toContain('params')
    expect(compactLook({ ...resolveLook({ style: 'illustration' }), params: { 'material.shade': 0.56 } }).params).toBeUndefined()
  })

  it('resolves params over legacy fields over style defaults', () => {
    const def = STYLE_CATALOG.illustration
    const plain = resolveStyleParams(def, resolveLook({ style: 'illustration' }))
    expect(plain.warnings).toEqual([])
    expect(plain.values['material.shade']).toBe(0.56)
    expect(plain.values['light:key.azimuth']).toBe(LOOK_DEFAULTS.light.azimuth)
    // A legacy field that differs from the generic default drives the parameter…
    const legacy = resolveLookStyle(resolveLook({ style: 'illustration', light: { azimuth: 20 }, shadow: 'contact', background: { color: '#96a2ff', dark: '#222169' } }))
    expect(legacy.values['light:key.azimuth']).toBe(20)
    expect(legacy.effective.shadow).toBe('contact')
    expect(legacy.effective.background).toEqual({ color: '#96a2ff', dark: '#222169' })
    // …and an explicit parameter wins over it.
    const both = resolveLookStyle(resolveLook({ style: 'illustration', light: { azimuth: 20 }, params: { 'light:key.azimuth': -45, 'shadow.type': 'none', 'background.color': '#ffffff' } }))
    expect(both.effective.light.azimuth).toBe(-45)
    expect(both.effective.shadow).toBe('none')
    expect(both.effective.background).toEqual({ color: '#ffffff', dark: '#1a1714' })
    // An automatic background stays automatic.
    expect(resolveLookStyle(resolveLook({ style: 'illustration' })).effective.background).toBe('auto')
    // Bad values fall back with a warning; out-of-range numbers clamp.
    const bad = resolveStyleParams(def, resolveLook({ style: 'illustration', params: { 'material.shade': 4, 'outline.color': 'red', 'nope.x': 1 } }))
    expect(bad.values['material.shade']).toBe(1)
    expect(bad.values['outline.color']).toBe(LOOK_DEFAULTS.outline.color)
    expect(bad.warnings).toHaveLength(3)
  })

  it('stubs take the legacy look fields as they are', () => {
    // A style without parameters (what a catalog stub looks like).
    const stub: StyleDef = { id: 'toon', label: 'Stub', description: 'Stub.', params: [], defaults: STUB_DEFAULTS }
    const eff = effectiveLook(stub, {}, resolveLook({ style: 'toon', shadow: 'none', outline: { enabled: false } }))
    expect(eff.shadow).toBe('none')
    expect(eff.outline.enabled).toBe(false)
  })
})

describe('style uniforms', () => {
  it('one uniform per parameter, written in place', () => {
    const def = STYLE_CATALOG.illustration
    const u = new StyleUniforms(def.params, resolveStyleParams(def, resolveLook({ style: 'illustration' })).values)
    const shade = u.float('material.shade')
    expect(shade.value).toBe(0.56)
    u.write({ 'material.shade': 0.3, 'outline.on': false, 'shadow.type': 'none' })
    expect(u.float('material.shade')).toBe(shade)
    expect(shade.value).toBe(0.3)
    expect(u.float('outline.on').value).toBe(0)
    expect(u.float('shadow.type').value).toBe(2)
    expect((u.color('background.color').value as Color).getHexString()).toBe(new Color('#F4F1ED').getHexString())
  })
})

describe('light rig', () => {
  it('builds editable lights aimed at the content and fitted for shadows', () => {
    const specs = [
      { id: 'key', label: 'Key', kind: 'soft' as const, color: '#ffeedd', intensity: 3, azimuth: 0, elevation: 45, shadow: true, softness: 0.5 },
      { id: 'sky', label: 'Sky', kind: 'hemisphere' as const, color: '#ddeeff', intensity: 1, groundColor: '#332211' },
    ]
    const rig = new StyleLightRig(specs, {})
    expect(rig.objects).toHaveLength(3) // key + its target + sky
    const key = rig.light('key') as DirectionalLight
    expect(key.castShadow).toBe(true)
    expect(rig.castsShadow).toBe(true)
    rig.fit({ bounds: new Box3().setFromArray([-1, 0, -1, 1, 2, 1]) })
    expect(key.position.y).toBeGreaterThan(2)
    expect(key.position.x).toBeCloseTo(0, 6)
    rig.update({ 'light:key.on': false, 'light:key.intensity': 5 })
    expect(key.visible).toBe(false)
    expect(key.intensity).toBe(5)
    expect(rig.castsShadow).toBe(false)
    rig.dispose()
    expect(rig.objects).toHaveLength(0)
  })
})

// -------------------------------------------------------------------------------------------------
// Binding
// -------------------------------------------------------------------------------------------------

function host() {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
  const scene = new Scene()
  const post = new PostPipeline(new WebGPURenderer({ canvas }), scene, new PerspectiveCamera())
  const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
  const binding = new StyleBinding({ scene, post, lookUniforms: createLookUniforms(), backend: 'webgl2', binders: () => [binder] })
  return { scene, post, binder, binding }
}

const envOf = (look: ReturnType<typeof resolveLook>): StyleEnv => {
  const eff = resolveLookStyle(look).effective
  return { effective: eff, background: { color: '#f4f1ed', dark: '#1a1714', auto: eff.background === 'auto' } }
}

function content() {
  const root = new Group()
  const red = new MeshStandardMaterial({ color: '#ff0000' })
  const map = new DataTexture(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]), 2, 2)
  const textured = new MeshStandardMaterial({ color: '#ffffff', map })
  const a = new Mesh(new BoxGeometry(), red)
  const b = new Mesh(new BoxGeometry(), textured)
  const multi = new Mesh(new BoxGeometry(), [red, new MeshBasicMaterial({ color: '#00ff00' })])
  root.add(a, b, multi)
  root.updateMatrixWorld(true)
  return { root, a, b, multi, red, textured, map }
}

/** Every node of a material's colour graph. */
function graphNodes(m: MeshBasicNodeMaterial): unknown[] {
  const out: unknown[] = []
  ;(m.colorNode as unknown as { traverse(cb: (n: unknown) => void): void }).traverse((n) => out.push(n))
  return out
}

describe('style binding', () => {
  it('restyles own materials (keeping texture maps) and restores the authored ones', async () => {
    const { binder, binding } = host()
    const c = content()
    binder.attach(c.root, 'http://x/')
    await binder.apply([])
    const look = resolveLook({ style: 'illustration' })
    binding.apply(look, envOf(look))
    expect(c.a.material).toBeInstanceOf(MeshBasicNodeMaterial)
    expect(c.a.material).not.toBe(c.red)
    const textured = c.b.material as MeshBasicNodeMaterial
    expect(graphNodes(textured).some((n) => (n as { isTextureNode?: boolean; value?: unknown }).isTextureNode === true && (n as { value: unknown }).value === c.map)).toBe(true)
    expect(Array.isArray(c.multi.material)).toBe(true)
    expect((c.multi.material as MeshBasicNodeMaterial[]).every((m) => m instanceof MeshBasicNodeMaterial)).toBe(true)
    expect((c.multi.material as MeshBasicNodeMaterial[])[0]).toBe(c.a.material) // same source → shared
    // Explicit materials win over the style.
    await binder.apply([{ id: 'm', preset: 'pbr', params: {} }])
    expect(c.a.material).not.toBeInstanceOf(MeshBasicNodeMaterial)
    await binder.apply([])
    expect(c.a.material).toBeInstanceOf(MeshBasicNodeMaterial)
    binding.apply(null, null)
    expect(c.a.material).toBe(c.red)
    expect(c.b.material).toBe(c.textured)
    expect((c.multi.material as unknown[])[0]).toBe(c.red)
    binder.dispose()
    binding.dispose()
  })

  it('reads skinned meshes as skinned sources', () => {
    const mesh = new SkinnedMesh(new BoxGeometry(), new MeshBasicMaterial({ color: '#123456' }))
    const src = styleSource(mesh, mesh.material as MeshBasicMaterial)
    expect(src.skinned).toBe(true)
    expect(`#${src.color.getHexString()}`).toBe('#123456')
  })

  it('same style updates in place; a parameter change does not rebuild materials', async () => {
    const { binder, binding } = host()
    const c = content()
    binder.attach(c.root, 'http://x/')
    await binder.apply([])
    const look = resolveLook({ style: 'illustration' })
    binding.apply(look, envOf(look))
    const m = c.a.material
    const runtime = binding.current
    const next = resolveLook({ style: 'illustration', params: { 'material.shade': 0.2 } })
    binding.apply(next, envOf(next))
    expect(binding.current).toBe(runtime)
    expect(c.a.material).toBe(m)
    binding.dispose()
  })

  it('falls back to source with a warning for a style without a runtime', () => {
    const { binding } = host()
    const oceanFactory = getStyleFactory('ocean')
    unregisterStyle('ocean')
    expect(getStyleFactory('ocean')).toBeUndefined()
    const look = resolveLook({ style: 'ocean' })
    const warnings = binding.apply(look, envOf(look))
    if (oceanFactory) registerStyle('ocean', oceanFactory)
    expect(warnings.some((w) => w.includes('"ocean"') && w.includes('source'))).toBe(true)
    expect(binding.state.requested).toBe('ocean')
    expect(binding.state.active).toBe('source')
    expect(registeredStyles()).toEqual(expect.arrayContaining(['source', 'illustration', 'felt']))
    binding.dispose()
  })

  it('switching styles disposes the previous runtime and leaves no lights, ground, extras, background or post behind', () => {
    const { scene, post, binder, binding } = host()
    const c = content()
    binder.attach(c.root, 'http://x/')
    const disposed: string[] = []
    const test: StyleFactory = () => {
      const light = new DirectionalLight()
      light.castShadow = true
      const ground = new Object3D()
      const extra = new Object3D()
      const material = new MeshBasicNodeMaterial()
      return {
        materialFor: () => material,
        lights: [light],
        ground,
        extras: [extra],
        backgroundNode: tslColor(0xff00ff),
        post: (input) => vec4(input.color.rgb.mul(0.5), input.color.a),
        update: () => {},
        setTime: () => {},
        setQuality: () => {},
        dispose: () => {
          material.dispose()
          disposed.push('test')
        },
      }
    }
    registerStyle('wire', test)
    try {
      const before = scene.children.length
      const look = resolveLook({ style: 'wire' })
      for (let i = 0; i < 3; i++) {
        binding.apply(look, envOf(look))
        binding.setContent({ roots: [c.root], groundY: 0, bounds: new Box3().setFromObject(c.root), mode: 'object' })
        binding.frame({ camera: new PerspectiveCamera(), keyDirection: [0, 1, 0], cameraAzimuth: 45, time: 0, transparent: false, width: 10, height: 10, pixelScale: 1 })
        expect(scene.children.length).toBe(before + 3) // light, ground, extra
        expect(binding.state).toMatchObject({ active: 'wire', lights: 1, ground: true, extras: 1, background: true, post: true })
        expect(binding.replacesSceneLights).toBe(true)
        expect(binding.castsShadow).toBe(true)
        // Transparent frames skip the style background.
        binding.frame({ camera: new PerspectiveCamera(), keyDirection: [0, 1, 0], cameraAzimuth: 45, time: 0, transparent: true, width: 10, height: 10, pixelScale: 1 })
        expect(scene.backgroundNode).toBeNull()
        const other = resolveLook({ style: i % 2 === 0 ? 'illustration' : 'source' })
        binding.apply(other, envOf(other))
        expect(disposed).toHaveLength(i + 1)
        expect(post.hasStylePost).toBe(false)
        expect(scene.backgroundNode).toBeNull()
        expect(binding.replacesSceneLights).toBe(false)
        expect(scene.children.filter((o) => o instanceof DirectionalLight)).toHaveLength(0)
        expect(scene.children.length).toBe(before + 1) // only the illustration/source ground
      }
      binding.apply(null, null)
      expect(scene.children.length).toBe(before)
      expect(post.active).toBe(false)
    } finally {
      unregisterStyle('wire')
      binding.dispose()
    }
  })
})
