import { describe, expect, it, vi } from 'vitest'
import {
  ThumbnailQueue,
  thumbKey,
  thumbPath,
  thumbSlug,
  type ThumbnailDeps,
  type ThumbState,
} from '../src/home/ThumbnailCache'
import { filterAssets, sortAssets, type HomeAsset } from '../src/home/model'

const blob = () => new Blob(['png'])

function makeDeps(files: Record<string, string>, over: Partial<ThumbnailDeps> = {}) {
  const cached = new Set<string>()
  const log = { render: [] as string[], save: [] as string[], active: 0, maxActive: 0 }
  const deps: ThumbnailDeps = {
    readText: async (p) => files[p] ?? null,
    hasCached: async (key) => cached.has(key),
    dependencies: (path, text) => (path.endsWith('.scene.json') ? (JSON.parse(text).objects as string[]) : []),
    render: async (job) => {
      log.active++
      log.maxActive = Math.max(log.maxActive, log.active)
      log.render.push(job.path)
      await new Promise((r) => setTimeout(r, 5))
      log.active--
      return blob()
    },
    save: async (key) => {
      log.save.push(key)
      cached.add(key)
    },
    ...over,
  }
  return { deps, log, cached }
}

const settle = () => new Promise((r) => setTimeout(r, 40))

describe('thumbnail cache key', () => {
  it('is <path-slug>-<hash8> and changes with the file text', async () => {
    const a = await thumbKey('objects/hero.object.json', '{"a":1}')
    const b = await thumbKey('objects/hero.object.json', '{"a":2}')
    expect(a).toMatch(/^objects-hero-object-[0-9a-f]{8}$/)
    expect(a).toBe(await thumbKey('objects/hero.object.json', '{"a":1}'))
    expect(a).not.toBe(b)
    expect(thumbPath(a)).toBe(`renders/.thumbs/${a}.png`)
    expect(thumbSlug('scenes/My Shot.scene.json')).toBe('scenes-My-Shot-scene')
  })

  it('a scene key also depends on its instances object texts', async () => {
    const one = await thumbKey('scenes/s.scene.json', 's', ['o1'])
    const two = await thumbKey('scenes/s.scene.json', 's', ['o2'])
    expect(one).not.toBe(two)
  })
})

describe('ThumbnailQueue', () => {
  it('renders one at a time and saves under the cache key', async () => {
    const files = { 'objects/a.object.json': 'A', 'objects/b.object.json': 'B', 'objects/c.object.json': 'C' }
    const { deps, log } = makeDeps(files)
    const q = new ThumbnailQueue(deps, () => {})
    for (const p of Object.keys(files)) q.request(p)
    await settle()
    await settle()
    expect(log.render).toEqual(Object.keys(files))
    expect(log.maxActive).toBe(1)
    expect(log.save).toHaveLength(3)
  })

  it('reuses a cached thumbnail while the text hash matches, re-renders when it changes', async () => {
    const files: Record<string, string> = { 'objects/a.object.json': 'A1' }
    const { deps, log } = makeDeps(files)
    const states: Record<string, ThumbState> = {}
    const q = new ThumbnailQueue(deps, (p, s) => (states[p] = s))
    q.request('objects/a.object.json')
    await settle()
    expect(log.render).toHaveLength(1)
    q.request('objects/a.object.json') // same text: cache hit
    await settle()
    expect(log.render).toHaveLength(1)
    expect(states['objects/a.object.json']!.status).toBe('ready')
    files['objects/a.object.json'] = 'A2' // change event
    q.request('objects/a.object.json')
    await settle()
    expect(log.render).toHaveLength(2)
    expect(states['objects/a.object.json']!.url).toContain('/__zee/asset/renders/.thumbs/')
  })

  it('a change event while the job runs re-renders afterwards', async () => {
    const files: Record<string, string> = { 'objects/a.object.json': 'A1' }
    const { deps, log } = makeDeps(files)
    const q = new ThumbnailQueue(deps, () => {})
    q.request('objects/a.object.json')
    await new Promise((r) => setTimeout(r, 2))
    files['objects/a.object.json'] = 'A2'
    q.request('objects/a.object.json')
    await settle()
    await settle()
    expect(log.render).toHaveLength(2)
    expect(log.maxActive).toBe(1)
  })

  it('reports a render failure as an error state and keeps going', async () => {
    const files = { 'objects/bad.object.json': 'x', 'objects/ok.object.json': 'y' }
    const { deps } = makeDeps(files, {
      render: async (job) => {
        if (job.path.includes('bad')) throw new Error('boom')
        return blob()
      },
    })
    const states: Record<string, ThumbState> = {}
    const q = new ThumbnailQueue(deps, (p, s) => (states[p] = s))
    q.request('objects/bad.object.json')
    q.request('objects/ok.object.json')
    await settle()
    expect(states['objects/bad.object.json']).toMatchObject({ status: 'error', error: 'boom' })
    expect(states['objects/ok.object.json']!.status).toBe('ready')
  })

  it('cancel drops the queue and ignores the job in flight', async () => {
    const files = { 'objects/a.object.json': 'A', 'objects/b.object.json': 'B' }
    const { deps, log } = makeDeps(files)
    const onUpdate = vi.fn()
    const q = new ThumbnailQueue(deps, onUpdate)
    q.request('objects/a.object.json')
    q.request('objects/b.object.json')
    while (log.render.length === 0) await new Promise((r) => setTimeout(r, 1))
    q.cancel()
    onUpdate.mockClear()
    await settle()
    expect(log.render).toEqual(['objects/a.object.json'])
    expect(log.save).toEqual([])
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('classifies characters from the object text', async () => {
    const files = { 'objects/c.object.json': JSON.stringify({ mesh: { kind: 'character' } }) }
    const { deps } = makeDeps(files)
    const states: Record<string, ThumbState> = {}
    const q = new ThumbnailQueue(deps, (p, s) => (states[p] = s))
    q.request('objects/c.object.json')
    await settle()
    expect(states['objects/c.object.json']!.kind).toBe('character')
  })
})

const asset = (path: string, name: string | null, id: string | null, kind: HomeAsset['kind'] = 'object'): HomeAsset => ({
  path,
  name,
  id,
  kind,
  error: null,
})

describe('home search and sort', () => {
  const items = [
    asset('objects/zed.object.json', 'Zed', 'zed-1'),
    asset('objects/alpha.object.json', 'Alpha', 'a-id'),
    asset('scenes/shot.scene.json', null, 'shot', 'scene'),
  ]

  it('filters by name or id, case-insensitively, falling back to the file name', () => {
    expect(filterAssets(items, 'ALP').map((i) => i.path)).toEqual(['objects/alpha.object.json'])
    expect(filterAssets(items, 'zed-1').map((i) => i.path)).toEqual(['objects/zed.object.json'])
    expect(filterAssets(items, 'shot').map((i) => i.path)).toEqual(['scenes/shot.scene.json'])
    expect(filterAssets(items, '  ')).toHaveLength(3)
    expect(filterAssets(items, 'nope')).toEqual([])
  })

  it('sorts by name, or by last change (most recent first, index order otherwise)', () => {
    expect(sortAssets(items, 'name', {}).map((i) => i.path)).toEqual([
      'objects/alpha.object.json',
      'scenes/shot.scene.json',
      'objects/zed.object.json',
    ])
    const modified = { 'objects/alpha.object.json': 5 }
    expect(sortAssets(items, 'modified', modified).map((i) => i.path)).toEqual([
      'objects/alpha.object.json',
      'objects/zed.object.json',
      'scenes/shot.scene.json',
    ])
  })
})
