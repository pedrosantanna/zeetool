import { BoxGeometry, PlaneGeometry, SphereGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { isWatertight } from '../src/mesh/watertight.js'

describe('isWatertight', () => {
  it('is true for a box', () => {
    expect(isWatertight(new BoxGeometry(1, 1, 1))).toBe(true)
  })
  it('is true for a sphere', () => {
    expect(isWatertight(new SphereGeometry(0.5, 16, 8))).toBe(true)
  })
  it('is false for a plane', () => {
    expect(isWatertight(new PlaneGeometry(1, 1))).toBe(false)
  })
})
