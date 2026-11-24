import { describe, expect, it } from 'vitest'
import { setObjectOptions } from '../src/components/viewportFraming'

describe('setObjectOptions', () => {
  it('frames the first load and a different object', () => {
    expect(setObjectOptions(null, 'hero')).toEqual({ keepCamera: false })
    expect(setObjectOptions('crate', 'hero')).toEqual({ keepCamera: false })
  })

  it('keeps the camera for another load of the same object id', () => {
    expect(setObjectOptions('hero', 'hero')).toEqual({ keepCamera: true })
  })
})
