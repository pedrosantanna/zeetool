import fs from 'node:fs/promises'
import { expect, test } from './helpers/test'
import { createWorkspace, readWorkspacePng, removeWorkspace, runCli, type Workspace, writeObject } from './helpers/workspace'
import { defaultObjectFile, hexToLinear, illustrationTones, type Look } from '../../engine/dist/index.js'

// `zee-tool render` of an object with look.style "illustration": two-tone shading, screen-space outlines
// and the flat cast shadow must all reach the output image.

let ws: Workspace

test.beforeEach(async () => {
  ws = await createWorkspace()
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

const BG = '#96a2ff'
const DARK = '#222169'

const toSrgb255 = (c: number) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))

test('an illustration look renders outlines at the silhouette and a flat cast shadow', async () => {
  test.setTimeout(120_000)
  const look: Look = {
    style: 'illustration',
    background: { color: BG, dark: DARK },
    light: { azimuth: -30, elevation: 62, followCamera: false },
    outline: { enabled: true, width: 1.25, crease: 35, color: '#1a1714' },
    shadow: 'flat',
  }
  const file = defaultObjectFile('look-box', 'Look box', { kind: 'primitive', primitive: 'box', size: [1, 0.6, 0.8] })
  file.materials = [{ id: 'main', preset: 'illustration', params: { color: '#ffb59e' } }]
  file.look = look
  await writeObject(ws, 'look-box', file)

  const r = await runCli(['render', 'look-box', '--preset', 'instagram-post'], ws.tmp)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  const rel = 'renders/look-box-instagram-post.png'
  const out = process.env.ZEE_LOOK_PNG_OUT
  if (out) await fs.copyFile(`${ws.root}/${rel}`, out)
  const png = await readWorkspacePng(ws, rel)
  const { data, width, height } = png
  const px = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return [data[i]!, data[i + 1]!, data[i + 2]!]
  }
  const near = (p: number[], q: number[], tol: number) => Math.abs(p[0]! - q[0]!) <= tol && Math.abs(p[1]! - q[1]!) <= tol && Math.abs(p[2]! - q[2]!) <= tol
  const bg = hexToLinear(BG).map(toSrgb255)
  const shadow = illustrationTones(BG, DARK).shadow.map(toSrgb255)
  const isInk = (p: number[]) => p[0]! < 70 && p[1]! < 70 && p[2]! < 70

  // The corners are the background color.
  expect(near(px(2, 2), bg, 3)).toBe(true)

  let ink = 0
  let inkAtSilhouette = 0
  let shadowPixels = 0
  const R = 4
  for (let y = R; y < height - R; y++) {
    for (let x = R; x < width - R; x++) {
      const p = px(x, y)
      if (near(p, shadow, 6)) shadowPixels++
      if (!isInk(p)) continue
      ink++
      // An outline pixel next to the background: the line sits on the silhouette.
      let touches = false
      for (let dy = -R; dy <= R && !touches; dy++) for (let dx = -R; dx <= R && !touches; dx++) touches = near(px(x + dx, y + dy), bg, 6)
      if (touches) inkAtSilhouette++
    }
  }
  expect(ink, 'dark outline pixels').toBeGreaterThan(1000)
  expect(inkAtSilhouette, 'outline pixels on the silhouette').toBeGreaterThan(500)
  expect(shadowPixels / (width * height), 'cast shadow area').toBeGreaterThan(0.005)
  // Two tones on the box: the lit base color and a darker shade.
  const lit = hexToLinear('#ffb59e').map(toSrgb255)
  let litPixels = 0
  for (let i = 0; i < data.length; i += 4) if (near([data[i]!, data[i + 1]!, data[i + 2]!], lit, 4)) litPixels++
  expect(litPixels, 'lit faces in the base color').toBeGreaterThan(5000)
})
