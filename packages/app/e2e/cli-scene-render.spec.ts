import { expect, test } from './helpers/test'
import { frameCount } from '../../engine/dist/index.js'
import {
  copyExampleWorkspace,
  gifFrameCount,
  nonBackgroundRatio,
  readScene,
  readWorkspaceFile,
  readWorkspacePng,
  removeWorkspace,
  runCli,
  sceneFile,
  sceneInstance,
  writeScene,
  type Workspace,
} from './helpers/workspace'

// `zee-tool render <scene>` headless, in a temp copy of the example workspace (examples/zee).

let ws: Workspace

test.beforeEach(async () => {
  ws = await copyExampleWorkspace()
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

test('zee-tool render showcase --preset instagram-post writes a 1080×1080 PNG of the scene', async () => {
  test.setTimeout(150_000)
  const r = await runCli(['render', 'showcase', '--preset', 'instagram-post'], ws.tmp, 120_000)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  expect(r.stderr).not.toContain('warning:')
  const png = await readWorkspacePng(ws, 'renders/showcase-instagram-post.png')
  expect([png.width, png.height]).toEqual([1080, 1080])
  expect(nonBackgroundRatio(png)).toBeGreaterThan(0.05)
})

test('zee-tool render showcase --preset gif-square writes a GIF with frameCount(duration, 15) frames', async () => {
  test.setTimeout(240_000)
  const { timeline } = await readScene(ws, 'scenes/showcase.scene.json')
  const r = await runCli(['render', 'showcase', '--preset', 'gif-square'], ws.tmp, 220_000)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  const gif = await readWorkspaceFile(ws, 'renders/showcase-gif-square.gif')
  expect(gif.readUInt16LE(6)).toBe(600)
  expect(gif.readUInt16LE(8)).toBe(600)
  expect(gifFrameCount(gif)).toBe(frameCount(timeline.duration, 15))
})

test('a scene instance with a missing object renders with a warning on stderr and exit code 0', async () => {
  test.setTimeout(150_000)
  await writeScene(
    ws,
    'partial',
    sceneFile('partial', 'Partial', [sceneInstance('cube', 'sample-cube', [-1, 0, 0]), sceneInstance('ghost', 'missing', [1, 0, 0])]),
  )
  const r = await runCli(['render', 'partial', '--preset', 'instagram-post'], ws.tmp, 120_000)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  expect(r.stderr).toContain('warning: ghost: Missing object: objects/missing.object.json')
  const png = await readWorkspacePng(ws, 'renders/partial-instagram-post.png')
  expect([png.width, png.height]).toEqual([1080, 1080])
  expect(nonBackgroundRatio(png)).toBeGreaterThan(0.02)
})
