import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/commands/render.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/commands/render.js')>()
  return {
    ...actual,
    runRender: vi.fn(async () => ({
      file: '/tmp/out.png',
      width: 10,
      height: 10,
      warnings: ['ghost: Missing object: objects/ghost.object.json'],
    })),
  }
})

const { main } = await import('../src/index.js')

afterEach(() => vi.restoreAllMocks())

describe('render warnings', () => {
  it('prints each instance error as "warning: ..." on stderr and still exits 0', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = vi.spyOn(console, 'log').mockImplementation(() => {})
    expect(await main(['render', 'shot', '--preset', 'instagram-post', '--scene'])).toBe(0)
    expect(err).toHaveBeenCalledWith('warning: ghost: Missing object: objects/ghost.object.json')
    expect(out).toHaveBeenCalledWith(expect.stringContaining('Rendered /tmp/out.png'))
  })
})
