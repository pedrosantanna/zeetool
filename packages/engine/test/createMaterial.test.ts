import { DataTexture, RedFormat, SRGBColorSpace, Texture } from 'three'
import {
  BackSide,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  MeshMatcapNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  MeshToonNodeMaterial,
} from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import type { MaterialSpec, ShaderPreset } from '../src/schema/material.js'
import { createMaterial, createMaterialContext, type MaterialContext } from '../src/shaders/createMaterial.js'

function ctx(overrides: Partial<MaterialContext> = {}): MaterialContext {
  return {
    ...createMaterialContext({
      objectBaseUrl: 'http://x/__zee/asset/zee/objects/',
      builtinBaseUrl: 'http://x/builtin/',
      loadTexture: async () => new Texture(),
    }),
    ...overrides,
  }
}

const preset = (p: ShaderPreset, params: MaterialSpec['params'] = {}): MaterialSpec => ({ id: 'm', preset: p, params })

describe('createMaterial presets', () => {
  const classes: [ShaderPreset, new () => object][] = [
    ['pbr', MeshStandardNodeMaterial],
    ['toon', MeshToonNodeMaterial],
    ['pixel', MeshLambertNodeMaterial],
    ['matcap', MeshMatcapNodeMaterial],
    ['clay', MeshStandardNodeMaterial],
    ['glass', MeshPhysicalNodeMaterial],
  ]
  for (const [name, cls] of classes) {
    it(`${name} builds a ${cls.name}`, async () => {
      const build = await createMaterial(preset(name), ctx())
      expect(build.material).toBeInstanceOf(cls)
      expect(build.key).toBe(`preset:${name}`)
      expect(build.warnings).toEqual([])
      build.dispose()
    })
  }

  it('drives every numeric and color param through uniforms, updated in place', async () => {
    const build = await createMaterial(preset('pbr', { roughness: 0.2, color: '#ff0000' }), ctx())
    const material = build.material as MeshStandardNodeMaterial
    const roughnessNode = material.roughnessNode
    expect(build.uniforms.roughness?.value).toBeCloseTo(0.2)
    expect(await build.update({ roughness: 0.9, color: '#00ff00' })).toEqual([])
    expect(material.roughnessNode).toBe(roughnessNode)
    expect(build.uniforms.roughness?.value).toBeCloseTo(0.9)
    expect((build.uniforms.color?.value as { g: number }).g).toBeCloseTo(1)
  })

  it('toon has one outline shell that hides when outlineWidth is 0', async () => {
    const build = await createMaterial(preset('toon', { outlineWidth: 0.02 }), ctx())
    expect(build.shells).toHaveLength(1)
    const shell = build.shells[0]!
    expect(shell).toBeInstanceOf(MeshBasicNodeMaterial)
    expect(shell.side).toBe(BackSide)
    expect(shell.visible).toBe(true)
    expect(shell.positionNode).not.toBeNull()
    await build.update({ outlineWidth: 0 })
    expect(shell.visible).toBe(false)
    await build.update({ outlineWidth: 0.05 })
    expect(shell.visible).toBe(true)
  })

  it('toon gradient map has one Nearest texel per band and is rebuilt when bands changes', async () => {
    const build = await createMaterial(preset('toon'), ctx())
    const material = build.material as MeshToonNodeMaterial
    const first = material.gradientMap as DataTexture
    expect(first).toBeInstanceOf(DataTexture)
    expect(first.image.width).toBe(3)
    expect(first.format).toBe(RedFormat)
    expect(first.generateMipmaps).toBe(false)
    expect(Array.from(first.image.data as Uint8Array)).toEqual([0, 128, 255])
    await build.update({ bands: 3, rimAmount: 0.5 })
    expect(material.gradientMap).toBe(first)
    await build.update({ bands: 5 })
    expect((material.gradientMap as DataTexture).image.width).toBe(5)
    expect(material.gradientMap).not.toBe(first)
  })

  it('pixel uses flat shading and a custom output node', async () => {
    const build = await createMaterial(preset('pixel'), ctx())
    expect(build.material.flatShading).toBe(true)
    expect(build.material.outputNode).not.toBeNull()
    await build.update({ dither: false })
    expect(build.uniforms.dither?.value).toBe(0)
  })

  it('glass is transparent', async () => {
    const build = await createMaterial(preset('glass'), ctx())
    expect(build.material.transparent).toBe(true)
  })

  it('surfaces resolveParams warnings for out-of-range and wrong-typed params', async () => {
    const build = await createMaterial(preset('toon', { bands: 50, color: 'red' }), ctx())
    expect(build.warnings).toEqual([
      'color: "red" is not a #rrggbb color, using default',
      'bands: 50 is outside 2–8, clamped to 8',
    ])
    expect(((build.material as MeshToonNodeMaterial).gradientMap as DataTexture).image.width).toBe(8)
    expect(await build.update({ rimAmount: 7 })).toEqual(['rimAmount: 7 is outside 0–1, clamped to 1'])
  })

  it('matcap loads the built-in texture through ctx.loadTexture and marks it sRGB', async () => {
    const urls: string[] = []
    const tex = new Texture()
    const build = await createMaterial(
      preset('matcap'),
      ctx({
        loadTexture: async (url) => {
          urls.push(url)
          return tex
        },
      }),
    )
    expect(urls).toEqual(['http://x/builtin/matcaps/clay.png'])
    const material = build.material as MeshMatcapNodeMaterial
    expect(material.matcap).toBe(tex)
    expect(tex.colorSpace).toBe(SRGBColorSpace)
    await build.update({ color: '#ff0000' })
    expect(urls).toHaveLength(1)
    await build.update({ matcap: './my-matcap.png' })
    expect(urls[1]).toBe('http://x/__zee/asset/zee/objects/my-matcap.png')
  })

  it('a matcap that fails to load is a warning, not an exception', async () => {
    const build = await createMaterial(
      preset('matcap'),
      ctx({ loadTexture: async () => Promise.reject(new Error('404')) }),
    )
    expect(build.warnings).toEqual(['matcap: could not load "builtin:matcaps/clay.png" (404)'])
    expect((build.material as MeshMatcapNodeMaterial).matcap).toBeNull()
  })

  it('dispose releases owned textures', async () => {
    const tex = new Texture()
    let disposed = 0
    tex.addEventListener('dispose', () => disposed++)
    const build = await createMaterial(preset('matcap'), ctx({ loadTexture: async () => tex }))
    build.dispose()
    expect(disposed).toBe(1)
  })
})

describe('createMaterialContext', () => {
  it('resolves builtin and relative refs', () => {
    const c = createMaterialContext({ objectBaseUrl: 'http://x/a/objects/', builtinBaseUrl: 'http://x/builtin/' })
    expect(c.resolveTexture('builtin:matcaps/clay.png')).toBe('http://x/builtin/matcaps/clay.png')
    expect(c.resolveTexture('../textures/wood.png')).toBe('http://x/a/textures/wood.png')
    expect(c.resolveModule('../shaders/stripes.tsl.js')).toBe('http://x/a/shaders/stripes.tsl.js')
  })
})
