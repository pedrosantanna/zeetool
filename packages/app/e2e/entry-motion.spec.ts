import fs from 'node:fs/promises'
import path from 'node:path'
import { PNG } from 'pngjs'
import { expect, test } from './helpers/test'
import {
  createWorkspace,
  FIXTURE_WORKSPACE,
  gifFrameCount,
  gifFrameData,
  readWorkspaceFile,
  readWorkspacePng,
  removeWorkspace,
  runCli,
  type Workspace,
  writeRawObject,
} from './helpers/workspace'

// Entry and idle motion of a code-modeled illustration prop, rendered headlessly with `zee-tool render`:
// stills at a few motion times (`--time`), the settled pose by default, and a turntable GIF.
// ZEE_ENTRY_STRIP_OUT=<file.png> saves the stills side by side; ZEE_ENTRY_GIF_OUT=<file.gif> saves the GIF.

let ws: Workspace

test.beforeEach(async () => {
  ws = await createWorkspace()
  await fs.copyFile(path.join(FIXTURE_WORKSPACE, 'objects/illustrations/box.model.js'), path.join(ws.objects, 'box.model.js'))
  const file = JSON.parse(await fs.readFile(path.join(FIXTURE_WORKSPACE, 'objects/illustrations/box.object.json'), 'utf8'))
  file.look = { style: 'illustration', background: { color: '#96A2FF', dark: '#222169' }, shadow: 'flat' }
  file.motion = { entry: true, idle: true }
  await writeRawObject(ws, 'box', file)
})

test.afterEach(async () => {
  await removeWorkspace(ws)
})

const BG = [0x96, 0xa2, 0xff]

/** Pixels that differ from the background by more than a small tolerance. */
function foreground(png: PNG): number {
  let n = 0
  for (let i = 0; i < png.data.length; i += 4) {
    const d = Math.abs(png.data[i]! - BG[0]!) + Math.abs(png.data[i + 1]! - BG[1]!) + Math.abs(png.data[i + 2]! - BG[2]!)
    if (d > 12) n++
  }
  return n
}

/** Pixels within `tol` (per channel) of `rgb`. */
function count(png: PNG, rgb: number[], tol: number): number {
  let n = 0
  for (let i = 0; i < png.data.length; i += 4) {
    if (Math.abs(png.data[i]! - rgb[0]!) <= tol && Math.abs(png.data[i + 1]! - rgb[1]!) <= tol && Math.abs(png.data[i + 2]! - rgb[2]!) <= tol) n++
  }
  return n
}

function diff(a: PNG, b: PNG): number {
  let n = 0
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i]! - b.data[i]!) + Math.abs(a.data[i + 1]! - b.data[i + 1]!) + Math.abs(a.data[i + 2]! - b.data[i + 2]!) > 12) n++
  }
  return n / (a.width * a.height)
}

async function still(time: number | null, name: string): Promise<PNG> {
  const out = `renders/${name}.png`
  const args = ['render', 'box', '--preset', 'instagram-post', '--out', path.join(ws.root, out)]
  if (time !== null) args.push('--time', String(time))
  const r = await runCli(args, ws.tmp)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  return readWorkspacePng(ws, out)
}

test('an illustration prop drops in part by part, deterministically, and settles', async () => {
  test.setTimeout(300_000)
  const times = [0, 0.12, 0.3, 0.5, 1.88] // the entry ends at the last delay (0.38 s) + 1.5 s
  const frames: PNG[] = []
  for (const t of times) frames.push(await still(t, `box-t${t}`))
  const settled = await still(null, 'box-settled')

  const strip = process.env.ZEE_ENTRY_STRIP_OUT
  if (strip) {
    const scale = 3
    const w = Math.floor(frames[0]!.width / scale)
    const h = Math.floor(frames[0]!.height / scale)
    const out = new PNG({ width: w * frames.length, height: h })
    frames.forEach((f, k) => {
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const si = (y * scale * f.width + x * scale) * 4
          const di = (y * out.width + k * w + x) * 4
          for (let c = 0; c < 4; c++) out.data[di + c] = f.data[si + c]!
        }
    })
    await fs.writeFile(strip, PNG.sync.write(out))
  }

  const fg = frames.map(foreground)
  // t = 0: only the big box (delay 0), high up; the label (white card) and the small peach box come later.
  expect(fg[0]!, 'something is drawn at t = 0').toBeGreaterThan(1000)
  const card = frames.map((f) => count(f, [255, 255, 255], 10))
  const peach = frames.map((f) => count(f, [0xf2, 0xd3, 0xc9], 10))
  expect(card[0], 'no label at t = 0').toBe(0)
  expect(peach[0], 'no small box at t = 0').toBe(0)
  expect(card[4]!, 'label at rest').toBeGreaterThan(500)
  expect(peach[4]!, 'small box at rest').toBeGreaterThan(2000)
  // The motion changes the picture.
  expect(diff(frames[0]!, frames[2]!), 't = 0 vs 0.3').toBeGreaterThan(0.01)
  expect(diff(frames[2]!, frames[3]!), 't = 0.3 vs 0.5').toBeGreaterThan(0.002)
  // The end of the entry is the settled pose an image renders by default.
  expect(diff(frames[4]!, settled), 'settled').toBeLessThan(0.001)
  // Deterministic: the same time renders the same image.
  const again = await still(0.3, 'box-t0.3-again')
  expect(diff(frames[2]!, again), 'same time, same image').toBeLessThan(0.0005)

})

test('a turntable GIF of an object renders duration × fps frames', async () => {
  test.setTimeout(300_000)
  const r = await runCli(['render', 'box', '--preset', 'gif-square', '--duration', '3', '--orbit', 'turntable', '--fps', '30'], ws.tmp, 240_000)
  expect(r.code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`).toBe(0)
  expect(r.stdout).toContain('90 frames')
  const gif = await readWorkspaceFile(ws, 'renders/box-gif-square.gif')
  expect(gifFrameCount(gif)).toBe(90)
  // Every frame is drawn anew (outlines included): the orbit and the motion change the picture all along.
  expect(new Set(gifFrameData(gif).map((b) => b.toString('base64'))).size).toBeGreaterThan(80)
  const out = process.env.ZEE_ENTRY_GIF_OUT
  if (out) await fs.writeFile(out, gif)
})
