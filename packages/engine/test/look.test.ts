import { BoxGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, Texture, Vector3 } from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  azimuthOf,
  directionFromAngles,
  hexToLinear,
  illustrationTones,
  isoDirection,
  ISO_ELEVATION,
  lightDirection,
  shadowProjection,
} from '../src/lighting/illustration.js'
import { assignOutlineIds, FIRST_OUTLINE_ID } from '../src/post/outline.js'
import { creaseCos, MAX_OUTLINE_RADIUS, outlinePixels, outlineRadius, pixelWorldSize } from '../src/post/outlineMath.js'
import { PostPipeline } from '../src/post/pipeline.js'
import { autoDarkTone, LOOK_DARK_ON_DARK, LOOK_DEFAULTS, LOOK_INK, lookSchema, resolveLook } from '../src/schema/look.js'
import { parseObjectFile, serializeObjectFile } from '../src/schema/object.js'
import { defaultSceneFile, parseSceneFile, serializeSceneFile } from '../src/schema/scene.js'
import { createMaterial, createMaterialContext } from '../src/shaders/createMaterial.js'
import { createLookUniforms } from '../src/shaders/lookUniforms.js'
import { PRESET_PARAMS, resolveParams } from '../src/shaders/params.js'
import { gradientTexture } from '../src/shaders/presets/toon.js'
import { MaterialBinder } from '../src/stage/materialBinding.js'
import { LookShadows } from '../src/stage/lookShadows.js'

const close = (a: number[], b: number[], eps = 1e-9) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, -Math.log10(eps)))
const defaultsOf = (p: keyof typeof PRESET_PARAMS) => resolveParams(PRESET_PARAMS[p], {}).values

describe('illustration presets', () => {
  it('illustration defaults: shade 0.56, k 0.36, tint 0.5, hard terminator', () => {
    expect(defaultsOf('illustration')).toEqual({ color: '#ffb59e', shade: 0.56, k: 0.36, tint: 0.5, softness: 0 })
  })

  it('plush has low-contrast bands and a rim', () => {
    const v = defaultsOf('plush')
    expect(v.bands).toBe(3)
    expect(v.contrast as number).toBeLessThan(0.5)
    expect(v.rim as number).toBeGreaterThan(0)
  })

  it('toon gains softness and outline px that default to the old look', () => {
    const v = defaultsOf('toon')
    expect(v.softness).toBe(0)
    expect(v.outlinePx).toBe(0)
    const hard = gradientTexture(3, 0)
    expect(Array.from(hard.image.data as Uint8Array)).toEqual([0, 128, 255])
    const soft = gradientTexture(3, 0.5)
    const data = Array.from(soft.image.data as Uint8Array)
    expect(data.length).toBe(256)
    expect(data[0]).toBe(0)
    expect(data[255]).toBe(255)
    // Monotonic, with in-between values where the bands meet.
    for (let i = 1; i < data.length; i++) expect(data[i]!).toBeGreaterThanOrEqual(data[i - 1]!)
    expect(data.some((x) => x > 0 && x < 128)).toBe(true)
  })

  it('builds unlit node materials that read the shared look uniforms', async () => {
    const look = createLookUniforms()
    const ctx = { ...createMaterialContext({ objectBaseUrl: 'http://x/', builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture() }), look }
    for (const p of ['illustration', 'plush'] as const) {
      const build = await createMaterial({ id: 'm', preset: p, params: {} }, ctx)
      expect(build.material).toBeInstanceOf(MeshBasicNodeMaterial)
      expect(build.warnings).toEqual([])
      expect(build.material.userData.zeePreset).toBe(p)
      build.dispose()
    }
    const toon = await createMaterial({ id: 'm', preset: 'toon', params: { outlineWidth: 0, outlinePx: 2 } }, ctx)
    expect(toon.shells[0]!.visible).toBe(true)
    await toon.update({ outlineWidth: 0, outlinePx: 0 })
    expect(toon.shells[0]!.visible).toBe(false)
    toon.dispose()
  })
})

describe('outline width math', () => {
  it('scales CSS px by the pixel ratio and the render supersample', () => {
    expect(outlinePixels(1.25, 1)).toBe(1.25)
    expect(outlinePixels(1.25, 2)).toBe(2.5)
    // Renders run at pixel ratio 1: width in output px × supersample.
    expect(outlinePixels(1.25, 1, 2)).toBe(2.5)
    expect(outlinePixels(1.25, 1, 4)).toBe(5)
    expect(outlinePixels(1.5, 2, 2)).toBe(6)
    expect(outlinePixels(-1, 2)).toBe(0)
    expect(outlinePixels(Number.NaN, 2)).toBe(0)
  })

  it('searches ceil(width / 2) rings, at least 1 and at most the cap', () => {
    expect(outlineRadius(0)).toBe(1)
    expect(outlineRadius(1.25)).toBe(1)
    expect(outlineRadius(2.5)).toBe(2)
    expect(outlineRadius(5)).toBe(3)
    expect(outlineRadius(100)).toBe(MAX_OUTLINE_RADIUS)
  })

  it('crease threshold and pixel world size', () => {
    expect(creaseCos(35)).toBeCloseTo(Math.cos((35 * Math.PI) / 180), 12)
    expect(pixelWorldSize({ ortho: true, top: 2, bottom: -2, zoom: 2 }, 1000).px0).toBeCloseTo(0.002, 12)
    expect(pixelWorldSize({ ortho: false, fov: 90 }, 500).pxK).toBeCloseTo(2 / 500, 12)
  })
})

describe('key light', () => {
  it('direction from azimuth/elevation', () => {
    close(directionFromAngles(0, 0), [0, 0, 1])
    close(directionFromAngles(90, 0), [1, 0, 0])
    close(directionFromAngles(0, 90), [0, 1, 0])
    const l = lightDirection(LOOK_DEFAULTS.light)
    const e = (62 * Math.PI) / 180
    const a = (-30 * Math.PI) / 180
    close(l, [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)])
    expect(Math.hypot(...l)).toBeCloseTo(1, 12)
  })

  it('follow-camera keeps the angle relative to the camera azimuth', () => {
    const light = { azimuth: -30, elevation: 62, followCamera: true }
    close(lightDirection(light, 45), lightDirection({ ...light, followCamera: false }))
    close(lightDirection(light, 135), directionFromAngles(60, 62))
    close(lightDirection({ ...light, followCamera: false }, 135), lightDirection({ ...light, followCamera: false }))
    expect(azimuthOf(1, 1)).toBeCloseTo(45, 12)
  })

  it('isometric camera is elevation 35.264°, azimuth 45°', () => {
    expect(ISO_ELEVATION).toBeCloseTo(35.264, 3)
    close(isoDirection(), [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)])
  })

  it('projects points along the light onto the ground plane', () => {
    const l = lightDirection(LOOK_DEFAULTS.light)
    const m = shadowProjection(l, 0.5)
    const apply = (p: number[]) => [0, 1, 2].map((r) => m[r * 4]! * p[0]! + m[r * 4 + 1]! * p[1]! + m[r * 4 + 2]! * p[2]! + m[r * 4 + 3]!)
    const p = [0.3, 2, -0.1]
    const q = apply(p)
    expect(q[1]).toBeCloseTo(0.5, 12)
    // q lies on the ray from p toward the light.
    const t = (p[1]! - 0.5) / l[1]
    close(q, [p[0]! - l[0] * t, 0.5, p[2]! - l[2] * t])
    close(apply([1, 0.5, 1]), [1, 0.5, 1])
  })
})

describe('tones', () => {
  it('derive the ambient tint and cast shadow from the background', () => {
    const t = illustrationTones('#96a2ff', '#222169')
    const bg = hexToLinear('#96a2ff')
    const mx = Math.max(...bg)
    close(t.hue, bg.map((c) => c / mx))
    close(t.ambient, t.hue.map((h) => 1 + (h - 1) * 0.5))
    const dark = hexToLinear('#222169')
    close(t.shadow, bg.map((c, i) => c * 0.56 * t.ambient[i]! + (dark[i]! - c * 0.56 * t.ambient[i]!) * 0.5))
    expect(new Color('#96a2ff').r).toBeCloseTo(bg[0], 6) // same space as three's Color
  })

  it('auto dark tone: indigo 900 on very dark grounds, ink otherwise', () => {
    expect(autoDarkTone('#1e1e1e')).toBe(LOOK_DARK_ON_DARK)
    expect(autoDarkTone('#f4f1ed')).toBe(LOOK_INK)
  })
})

describe('look schema', () => {
  it('fills every default', () => {
    expect(resolveLook({})).toEqual({
      style: 'source',
      background: 'auto',
      light: { azimuth: -30, elevation: 62, followCamera: false },
      outline: { enabled: true, width: 1.25, crease: 35, color: '#1a1714' },
      shadow: 'flat',
    })
    expect(resolveLook({ style: 'illustration', outline: { width: 2 } }).outline).toEqual({ enabled: true, width: 2, crease: 35, color: '#1a1714' })
  })

  it('rejects bad values', () => {
    expect(lookSchema.safeParse({ style: 'cartoon' }).success).toBe(false)
    expect(lookSchema.safeParse({ background: { color: 'red', dark: '#000000' } }).success).toBe(false)
    expect(lookSchema.safeParse({ shadow: 'soft' }).success).toBe(false)
    expect(lookSchema.safeParse({ extra: 1 }).success).toBe(false)
  })

  it('round-trips through object and scene files; absent stays absent', () => {
    const look = {
      style: 'illustration',
      background: { color: '#96a2ff', dark: '#222169' },
      light: { azimuth: 20, elevation: 45, followCamera: true },
      outline: { enabled: false, width: 2, crease: 40, color: '#000000' },
      shadow: 'contact',
    }
    const obj = parseObjectFile({ version: 3, id: 'box', name: 'Box', mesh: { kind: 'primitive', primitive: 'box' }, look }, 'box.object.json')
    expect(obj.look).toEqual(look)
    const again = parseObjectFile(JSON.parse(serializeObjectFile(obj)), 'box.object.json')
    expect(again).toEqual(obj)
    const plain = parseObjectFile({ version: 3, id: 'box', name: 'Box', mesh: { kind: 'primitive', primitive: 'box' } }, 'box.object.json')
    expect(plain.look).toBeUndefined()
    expect(serializeObjectFile(plain)).not.toContain('look')

    const scene = parseSceneFile({ ...defaultSceneFile('s', 'S'), look: { style: 'plush' } }, 's.scene.json')
    expect(scene.look).toEqual(resolveLook({ style: 'plush' }))
    expect(parseSceneFile(JSON.parse(serializeSceneFile(scene)), 's.scene.json')).toEqual(scene)
    expect(serializeSceneFile(defaultSceneFile('s', 'S'))).not.toContain('look')
  })
})

describe('outline ids', () => {
  it('meshes of one part share an id; others get their own; ids start above the background class', () => {
    const root = new Group()
    const part = new Group()
    part.userData.part = 'lid'
    const a = new Mesh(new BoxGeometry())
    const b = new Mesh(new BoxGeometry())
    part.add(a, b)
    const c = new Mesh(new BoxGeometry())
    c.userData.part = 'lid'
    const d = new Mesh(new BoxGeometry())
    root.add(part, c, d)
    const other = new Group()
    const e = new Mesh(new BoxGeometry())
    e.userData.part = 'lid'
    other.add(e)
    expect(assignOutlineIds([root, other])).toBe(3)
    expect(a.userData.zeeOutlineId).toBe(FIRST_OUTLINE_ID)
    expect(b.userData.zeeOutlineId).toBe(FIRST_OUTLINE_ID)
    expect(c.userData.zeeOutlineId).toBe(FIRST_OUTLINE_ID)
    expect(d.userData.zeeOutlineId).toBe(FIRST_OUTLINE_ID + 1)
    expect(e.userData.zeeOutlineId).toBe(FIRST_OUTLINE_ID + 2)
  })
})

describe('PostPipeline outlines', () => {
  function make() {
    const canvas = { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
    return new PostPipeline(new WebGPURenderer({ canvas }), new Scene(), new PerspectiveCamera())
  }

  it('turning outlines on activates the pipeline; settings changes do not rebuild', () => {
    const p = make()
    expect(p.active).toBe(false)
    p.setOutline({ width: 1.25, crease: 35, color: '#1a1714' })
    expect(p.active).toBe(true)
    expect(p.rebuildCount).toBe(1)
    p.setOutline({ width: 2, crease: 40, color: '#000000' })
    expect(p.rebuildCount).toBe(1)
    p.setEffects([{ kind: 'vignette', amount: 0.5, softness: 0.4 }])
    expect(p.rebuildCount).toBe(2)
    p.setOutline(null)
    expect(p.rebuildCount).toBe(3)
    expect(p.active).toBe(true)
    p.setEffects([])
    expect(p.active).toBe(false)
    p.dispose()
  })
})

describe('own-material styles', () => {
  it('restyles meshes of materials: [] by their own color and restores the originals', async () => {
    const root = new Group()
    const red = new MeshStandardMaterial({ color: '#ff0000', side: DoubleSide })
    const blue = new MeshBasicMaterial({ color: '#0000ff' })
    const m1 = new Mesh(new BoxGeometry(), red)
    const m2 = new Mesh(new BoxGeometry(), blue)
    const m3 = new Mesh(new BoxGeometry(), red)
    root.add(m1, m2, m3)
    const binder = new MaterialBinder({ builtinBaseUrl: 'http://x/b/', loadTexture: async () => new Texture(), look: createLookUniforms() })
    binder.attach(root, 'http://x/')
    await binder.apply([])
    expect(m1.material).toBe(red)
    binder.setOwnStyle('illustration')
    expect(m1.material).toBeInstanceOf(MeshBasicNodeMaterial)
    expect(m1.material).toBe(m3.material) // shared per color and side
    expect(m2.material).not.toBe(m1.material)
    expect((m1.material as MeshBasicNodeMaterial).side).toBe(DoubleSide)
    expect((m1.material as MeshBasicNodeMaterial).userData.zeeParams.color).toBe('#ff0000')
    binder.setOwnStyle(null)
    expect(m1.material).toBe(red)
    expect(m2.material).toBe(blue)
    binder.setOwnStyle('plush')
    await binder.apply([{ id: 'm', preset: 'pbr', params: {} }])
    expect(m1.material).not.toBeInstanceOf(MeshBasicNodeMaterial) // explicit materials win
    binder.detach()
    expect(m1.material).toBe(red)
    binder.dispose()
  })
})

describe('flat shadow', () => {
  it('projects every caster onto the ground and skips noShadow meshes', () => {
    const shadows = new LookShadows()
    const root = new Group()
    const a = new Mesh(new BoxGeometry())
    a.position.set(0, 1, 0)
    const b = new Mesh(new BoxGeometry())
    b.userData.noShadow = true
    root.add(a, b)
    root.updateMatrixWorld(true)
    shadows.setMode('flat')
    shadows.setContent([root], 0)
    expect(shadows.count).toBe(1)
    shadows.setLight([0, 1, 0])
    shadows.update()
    const shadow = shadows.group.children.find((c) => c instanceof Mesh && c.name !== '__zee_contact_shadow') as Mesh
    const top = new Vector3(0.5, 0.5, 0.5).applyMatrix4(shadow.matrix)
    expect(top.y).toBeCloseTo(0.004, 6)
    expect(top.x).toBeCloseTo(0.5, 6)
    expect(shadows.group.userData.zeeHelper).toBe(true)
    shadows.setMode('none')
    expect(shadows.group.visible).toBe(false)
    shadows.dispose()
  })
})
