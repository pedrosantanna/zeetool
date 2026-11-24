import { Color, Texture } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createMaterial, type MaterialContext, ShaderModuleError } from '../src/shaders/createMaterial.js'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/shaders')

function ctx(moduleVersion?: number): MaterialContext {
  return {
    resolveTexture: (ref) => ref,
    resolveModule: (ref) => pathToFileURL(join(fixtures, ref)).href,
    loadTexture: async () => new Texture(),
    ...(moduleVersion === undefined ? {} : { moduleVersion }),
  }
}

const spec = (module: string, params: Record<string, string | number | boolean> = {}) => ({ id: 'm', module, params })

describe('custom shader modules', () => {
  it('builds stripes.tsl.js with a colorNode and update-able uniforms', async () => {
    const build = await createMaterial(spec('stripes.tsl.js', { count: 12 }), ctx())
    expect(build.key).toBe(`module:${pathToFileURL(join(fixtures, 'stripes.tsl.js')).href}`)
    expect(build.material).toBeInstanceOf(MeshStandardNodeMaterial)
    expect(build.material.colorNode).not.toBeNull()
    expect(build.params.map((p) => p.key)).toEqual(['colorA', 'colorB', 'count'])
    expect(build.warnings).toEqual([])

    const colorA = build.uniforms.colorA!
    const count = build.uniforms.count!
    expect(count.value).toBe(12)
    expect((colorA.value as Color).getHexString()).toBe('ff5a36')
    const colorNode = build.material.colorNode

    expect(await build.update({ colorA: '#000000', count: 3 })).toEqual([])
    expect((colorA.value as Color).getHexString()).toBe('000000')
    expect(count.value).toBe(3)
    expect(build.material.colorNode).toBe(colorNode)

    expect(await build.update({ count: 100 })).toEqual(['count: 100 is outside 1–64, clamped to 64'])
    expect(count.value).toBe(64)
  })

  it('a different moduleVersion re-imports the module', async () => {
    const a = await createMaterial(spec('stripes.tsl.js'), ctx(1))
    const b = await createMaterial(spec('stripes.tsl.js'), ctx(2))
    expect(a.key).toBe(b.key)
    expect(a.material).not.toBe(b.material)
  })

  const failures: [string, RegExp][] = [
    ['broken-syntax.tsl.js', /./],
    ['throws.tsl.js', /^factory exploded$/],
    ['bad-params.tsl.js', /^params\.0\.default: expected a #rrggbb color$/],
    ['unknown-key.tsl.js', /^returned key "colourNode" is not one of colorNode, /],
    ['missing.tsl.js', /./],
  ]
  for (const [file, message] of failures) {
    it(`${file} rejects with ShaderModuleError`, async () => {
      const err = await createMaterial(spec(file), ctx()).then(
        () => null,
        (e: unknown) => e,
      )
      expect(err).toBeInstanceOf(ShaderModuleError)
      const e = err as ShaderModuleError
      expect(e.name).toBe('ShaderModuleError')
      expect(e.module).toBe(file)
      expect(e.message).toMatch(message)
      expect(e.cause).toBeDefined()
    })
  }
})
