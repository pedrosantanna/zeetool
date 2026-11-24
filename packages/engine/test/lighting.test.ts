import { Color, DirectionalLight, HemisphereLight, type Light, MathUtils, SpotLight } from 'three'
import { describe, expect, it } from 'vitest'
import { LIGHTING_PRESET_IDS } from '../src/schema/scene.js'
import { LIGHTING_PRESETS } from '../src/lighting/presets.js'
import { buildLightRig } from '../src/lighting/rig.js'

function lightsOf(group: { children: unknown[] }): Light[] {
  return group.children.filter((c): c is Light => (c as Light).isLight === true)
}

describe('LIGHTING_PRESETS', () => {
  it('has every preset id with a label', () => {
    for (const id of LIGHTING_PRESET_IDS) {
      expect(LIGHTING_PRESETS[id], id).toBeDefined()
      expect(LIGHTING_PRESETS[id].label.length).toBeGreaterThan(0)
    }
    expect(Object.keys(LIGHTING_PRESETS).sort()).toEqual([...LIGHTING_PRESET_IDS].sort())
  })

  it('none has no lights, the others have at least one', () => {
    expect(LIGHTING_PRESETS.none.lights).toEqual([])
    for (const id of LIGHTING_PRESET_IDS) if (id !== 'none') expect(LIGHTING_PRESETS[id].lights.length).toBeGreaterThan(0)
  })

  it('uses valid colors and positive intensities', () => {
    const valid = /^#[0-9a-f]{6}$/i
    for (const id of LIGHTING_PRESET_IDS)
      for (const l of LIGHTING_PRESETS[id].lights) {
        expect(l.color).toMatch(valid)
        if (l.groundColor) expect(l.groundColor).toMatch(valid)
        expect(l.intensity).toBeGreaterThan(0)
        if (l.type === 'hemisphere') expect(l.groundColor).toBeDefined()
      }
  })

  it('studio is key + fill + rim + hemisphere', () => {
    const l = LIGHTING_PRESETS.studio.lights
    expect(l.map((x) => x.type)).toEqual(['directional', 'directional', 'directional', 'hemisphere'])
    expect(l.map((x) => x.intensity)).toEqual([3, 1, 2, 0.4])
    expect(l[0]?.position).toEqual([3, 4, 2])
  })

  it('only the outdoor sun casts shadows', () => {
    for (const id of LIGHTING_PRESET_IDS)
      for (const l of LIGHTING_PRESETS[id].lights) expect(!!l.castShadow).toBe(id === 'outdoor' && l.type === 'directional')
  })
})

describe('buildLightRig', () => {
  it('names the group and creates one light per def', () => {
    const g = buildLightRig('studio', { intensity: 1, rotation: 0 })
    expect(g.name).toBe('__zee_lights')
    const lights = lightsOf(g)
    expect(lights).toHaveLength(4)
    expect(lights[0]).toBeInstanceOf(DirectionalLight)
    expect(lights[3]).toBeInstanceOf(HemisphereLight)
    expect(lights[0]?.intensity).toBe(3)
    expect(lights[0]?.color.getHex()).toBe(new Color('#ffffff').getHex())
    expect(lights[0]?.position.toArray()).toEqual([3, 4, 2])
  })

  it('scales intensity and rotates around Y in degrees', () => {
    const g = buildLightRig('studio', { intensity: 2, rotation: 90 })
    expect(lightsOf(g).map((l) => l.intensity)).toEqual([6, 2, 4, 0.8])
    expect(g.rotation.y).toBeCloseTo(MathUtils.degToRad(90))
  })

  it('none yields an empty group', () => {
    expect(lightsOf(buildLightRig('none', { intensity: 1, rotation: 0 }))).toHaveLength(0)
  })

  it('dramatic spot has a 25 degree angle', () => {
    const spot = lightsOf(buildLightRig('dramatic', { intensity: 1, rotation: 0 })).find((l) => l instanceof SpotLight) as SpotLight
    expect(spot.angle).toBeCloseTo(MathUtils.degToRad(25))
    expect(spot.intensity).toBe(6)
  })

  it('outdoor sun casts a 2048 shadow with a +-6 frustum', () => {
    const sun = lightsOf(buildLightRig('outdoor', { intensity: 1, rotation: 0 })).find(
      (l) => l instanceof DirectionalLight,
    ) as DirectionalLight
    expect(sun.castShadow).toBe(true)
    expect(sun.shadow.mapSize.x).toBe(2048)
    expect(sun.shadow.mapSize.y).toBe(2048)
    const cam = sun.shadow.camera
    expect([cam.left, cam.right, cam.top, cam.bottom]).toEqual([-6, 6, 6, -6])
  })

  it('directional targets live in the group so they rotate with it', () => {
    const g = buildLightRig('rim', { intensity: 1, rotation: 0 })
    for (const l of lightsOf(g)) if (l instanceof DirectionalLight) expect(g.children).toContain(l.target)
  })
})
