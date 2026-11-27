import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './helpers/test'
import { stackedBoxesGlb } from './helpers/gltf'
import { createWorkspace, readWorkspacePng, removeWorkspace, runCli, type Workspace, writeRawObject } from './helpers/workspace'

// look.explode in a CLI render: the camera frames the spread parts, so none is cut off at the image edge.

let ws: Workspace

test.beforeEach(async () => {
  ws = await createWorkspace()
  await fs.writeFile(path.join(ws.objects, 'stack.glb'), await stackedBoxesGlb(3, 0.1))
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

const BG = '#96a2ff'

async function renderRows(id: string, explode?: { amount: number; axis: 'x' | 'y' | 'z' }): Promise<{ edge: number; content: number }> {
  await writeRawObject(ws, id, {
    version: 3,
    id,
    name: id,
    mesh: { kind: 'glb', src: './stack.glb' },
    look: { style: 'source', background: { color: BG, dark: '#222169' }, shadow: 'none', outline: { enabled: false }, ...(explode ? { explode } : {}) },
  })
  const r = await runCli(['render', id, '--preset', 'instagram-post'], ws.tmp)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  const { data, width, height } = await readWorkspacePng(ws, `renders/${id}-instagram-post.png`)
  const bg = [data[0]!, data[1]!, data[2]!]
  const isContent = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return Math.abs(data[i]! - bg[0]!) > 12 || Math.abs(data[i + 1]! - bg[1]!) > 12 || Math.abs(data[i + 2]! - bg[2]!) > 12
  }
  let edge = 0
  let content = 0
  for (let x = 0; x < width; x++) {
    if (isContent(x, 0)) edge++
    if (isContent(x, height - 1)) edge++
  }
  for (let y = 0; y < height; y++) if (isContent(Math.floor(width / 2), y)) content++
  return { edge, content }
}

test('a render of an exploded view frames the spread parts inside the image', async () => {
  test.setTimeout(180_000)
  const assembled = await renderRows('stack')
  const spread = await renderRows('stack-spread', { amount: 3, axis: 'y' })
  expect(assembled.edge).toBe(0)
  expect(spread.edge).toBe(0)
  // Gaps between the spread parts: the content rows along the centre column are fewer than the framed height allows.
  expect(spread.content).toBeGreaterThan(0)
})
