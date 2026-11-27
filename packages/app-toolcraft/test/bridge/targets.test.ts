import { describe, expect, it } from 'vitest'
import { documentToToolcraft, decodeTarget, encodeTarget } from '../../src/zee/bridge'
import { catalog, objectDoc, objects, sceneDoc, scenes } from './fixtures'

describe('targets', () => {
  it('round-trips every leaf of every fixture', () => {
    let count = 0
    const check = (leaves: Record<string, readonly (string | number)[]>) => {
      for (const [target, leaf] of Object.entries(leaves)) {
        expect(target).toMatch(/^[a-z0-9._-]+$/)
        expect(encodeTarget(leaf)).toBe(target)
        expect(decodeTarget(target)).toEqual(leaf)
        count++
      }
    }
    for (const { file } of objects) check(documentToToolcraft(objectDoc(file), catalog, { selection: null }).leaves)
    for (const { file } of scenes) {
      check(documentToToolcraft(sceneDoc(file), catalog, { selection: null }).leaves)
      for (const inst of file.instances) check(documentToToolcraft(sceneDoc(file), catalog, { selection: inst.id }).leaves)
    }
    expect(count).toBeGreaterThan(50)
  })

  it('encodes the colon and camel case of param ids', () => {
    const leaf = ['look', 'params', 'light:key.azimuth'] as const
    expect(encodeTarget(leaf)).toBe('look.params.light_1key_2azimuth')
    expect(decodeTarget('look.params.light_1key_2azimuth')).toEqual(leaf)
    const camel = ['look', 'params', 'post:grain.followCamera']
    expect(encodeTarget(camel)).toBe('look.params.post_1grain_2follow_camera')
    expect(decodeTarget(encodeTarget(camel))).toEqual(camel)
    expect(decodeTarget(encodeTarget(['instances', 3, 'transform']))).toEqual(['instances', 3, 'transform'])
    expect(decodeTarget(encodeTarget(['a', '3d_x', 'B-c']))).toEqual(['a', '3d_x', 'B-c'])
  })

  it('rejects a target outside the alphabet', () => {
    expect(() => decodeTarget('Look.style')).toThrow()
    expect(() => decodeTarget('look style')).toThrow()
    expect(() => decodeTarget('look..style')).toThrow()
    expect(() => decodeTarget('look._9')).toThrow()
    expect(() => decodeTarget('look.light:key')).toThrow()
    expect(() => decodeTarget('look.01')).toThrow()
    expect(() => encodeTarget([])).toThrow()
    expect(() => encodeTarget(['a', ''])).toThrow()
  })
})
