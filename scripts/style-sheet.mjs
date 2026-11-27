// Renders the style contact sheets: for each style, a fixed test set rendered by the headless RenderView into a 3x2
// sheet (cells of 800 px, 2400x1600 px) at <out>/<id>.png. Cells, row-major:
//   scene      a street corner of seven props (tree, bench, lamp, crate, cone, plant, kiosk) as a multi-object scene,
//              camera from the style's fit (projection, elevation, azimuth, focal length)
//   character  the skinned procedural character, walk loop, three-quarter view (default time 0.35 s: mid-stride)
//   bust       a code-modeled stylized bust (sweater, glasses, moustache, beanie), portrait camera
//   prop       the delivery box (object mode)
//   glb        a GLB with a generated checker texture (checks that the style keeps texture maps; object mode)
//   shapes     sphere, rounded box and torus knot with a fixed camera (reads terminators)
//
// Usage: node scripts/style-sheet.mjs [--style <id>[,<id>…]] [--out <dir>] [--time <s>] [--suffix <text>]
//          [--params '<json>'] [--background '#rrggbb'] [--dark '#rrggbb'] [--cells scene,bust] [--cell-out]
//          [--camera '<json>']
// (default: every style into docs/media/styles; `pnpm styles:sheet` builds first, then runs this.)
//   --time         renders every cell at that stage time (animated styles: ocean, hologram) and names the file
//                  <id>-t<time>.png unless --suffix says otherwise (`--suffix ''` keeps <id>.png). Without it the
//                  character cell renders at 0.35 s and every other cell at 0.
//   --browser      launch this browser binary instead of the headless shell, with --flag=<arg> (repeatable, with the `=`)
//                  as Chromium flags: the real WebGPU backend is
//                  --browser "$HOME/Library/Caches/ms-playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" --flag=--enable-unsafe-webgpu
//                  Console errors and warnings of a style are written to <id><suffix>.console.json when there are any.
//   --preset       a preset of the style (StyleDef.presets, read from the built engine); its params go under --params
//                  and the file is named <id>-<preset>.png unless --suffix says otherwise.
//   --surfaces     look.surfaces as JSON: '{"hair":{"surface":"wool"},"garment:sweater":{"pattern":{"kind":"stripes"}}}'
//                  (keys: default, a part tag, or <tag>:<name>; judge it on the bust and character cells).
//   --decals       look.decals as JSON (a list).
//   --params       look params merged into the look of every cell, e.g. '{"material.x": 1, "light:key.azimuth": 20}'.
//   --background   explicit look.background colour (--dark sets its dark tone; derived from the colour when omitted).
//   --cells        render only these cells, laid out in one row (the sheet is 800 px tall and 800 px per cell wide).
//   --cell-out     also write each rendered cell at full render resolution as <id><suffix>-<cell>.png.
//   --camera       partial override of the scene cell camera: '{"projection":"perspective","fov":30,"position":[3,2,5],"target":[0,0.5,0]}'.
// It works in a temporary workspace (never in examples/zee; its own fixtures are in scripts/style-sheet-fixtures) and
// needs the built engine, cli and app node bundle. ZEE_CHROMIUM_PATH points at a local Chromium (see packages/cli).
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('..', import.meta.url))
const fromRoot = (p) => path.join(root, p)
const { PNG } = createRequire(fromRoot('packages/engine/package.json'))('pngjs')

const CELL = 800
const COLS = 3
const PRESET = 'instagram-post' // 1080x1080, opaque, supersample 2
const BISCUIT = { color: '#F4F1ED', dark: '#1a1714' }
const CELL_IDS = ['scene', 'character', 'bust', 'prop', 'glb', 'shapes']
const CHARACTER_TIME = 0.35

async function importBuilt(rel) {
  const file = fromRoot(rel)
  try {
    await fs.access(file)
  } catch {
    throw new Error(`${rel} is missing: run \`pnpm styles:sheet\` (it builds the engine, cli and app first) or \`pnpm build\``)
  }
  return import(pathToFileURL(file).href)
}

const USAGE = `Usage: node scripts/style-sheet.mjs [--style <id>[,<id>…]] [--out <dir>] [--time <s>] [--suffix <text>]
         [--browser <path>] [--flag=<arg>…] [--preset <presetId>] [--surfaces '<json>'] [--decals '<json>'] [--params '<json>'] [--background '#rrggbb'] [--dark '#rrggbb'] [--cells ${CELL_IDS.join(',')}]
         [--cell-out] [--camera '<json>']`

function fail(message) {
  console.error(message)
  process.exit(2)
}

const { values } = parseArgs({
  options: {
    style: { type: 'string', multiple: true },
    out: { type: 'string' },
    time: { type: 'string' },
    suffix: { type: 'string' },
    params: { type: 'string' },
    preset: { type: 'string' },
    surfaces: { type: 'string' },
    decals: { type: 'string' },
    browser: { type: 'string' },
    flag: { type: 'string', multiple: true },
    background: { type: 'string' },
    dark: { type: 'string' },
    cells: { type: 'string' },
    'cell-out': { type: 'boolean' },
    camera: { type: 'string' },
    help: { type: 'boolean' },
  },
})
if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const engine = await importBuilt('packages/engine/dist/index.js')
const cli = await importBuilt('packages/cli/dist/index.js')
const { launchChromium } = await importBuilt('packages/cli/dist/headless/browser.js')
const { chromium } = createRequire(fromRoot('packages/cli/package.json'))('playwright-core')

const requested = (values.style ?? []).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean)
for (const id of requested) {
  if (!engine.STYLE_IDS.includes(id)) fail(`Unknown style "${id}". Styles: ${engine.STYLE_IDS.join(', ')}`)
}
const styles = requested.length > 0 ? requested : [...engine.STYLE_IDS]
const time = values.time === undefined ? null : Number(values.time)
if (time !== null && !Number.isFinite(time)) fail(`--time expects seconds, got "${values.time}"`)
const suffix = values.suffix ?? `${values.preset ? `-${values.preset}` : ''}${time === null ? '' : `-t${time}`}`
const outDir = path.resolve(process.cwd(), values.out ?? fromRoot('docs/media/styles'))

const HEX = /^#[0-9a-fA-F]{6}$/
function parseJson(name, text, isValid) {
  let v
  try {
    v = JSON.parse(text)
  } catch (e) {
    fail(`--${name} expects JSON: ${e.message}`)
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v) || !isValid(v)) fail(`--${name} expects a JSON object, got ${text}`)
  return v
}
const extraParams = values.params === undefined ? {} : parseJson('params', values.params, () => true)
const cameraOverride = values.camera === undefined ? {} : parseJson('camera', values.camera, () => true)
if (values.background !== undefined && !HEX.test(values.background)) fail(`--background expects #rrggbb, got "${values.background}"`)
if (values.dark !== undefined && !HEX.test(values.dark)) fail(`--dark expects #rrggbb, got "${values.dark}"`)
const requestedCells = (values.cells ?? '').split(',').map((s) => s.trim()).filter(Boolean)
for (const c of requestedCells) if (!CELL_IDS.includes(c)) fail(`Unknown cell "${c}". Cells: ${CELL_IDS.join(', ')}`)
const cells = requestedCells.length > 0 ? CELL_IDS.filter((c) => requestedCells.includes(c)) : CELL_IDS
const cols = requestedCells.length > 0 ? cells.length : COLS
const rows = requestedCells.length > 0 ? 1 : Math.ceil(CELL_IDS.length / COLS)
const SHEET_W = CELL * cols
const SHEET_H = CELL * rows

// ------------------------------------------------------------------------------------------------
// Test set
// ------------------------------------------------------------------------------------------------

/** One code-modeled shape per `params.shape`: sphere, rounded box or torus knot, each in its own palette colour. */
const SHAPE_MODULE = `// Style sheet test shapes (generated by scripts/style-sheet.mjs).
export default function build(kit, params = {}) {
  const { THREE, palette: P } = kit
  const g = new THREE.Group()
  const shape = params.shape ?? 'sphere'
  if (shape === 'sphere') {
    g.add(kit.mesh(new THREE.SphereGeometry(0.45, 64, 48), P.peach[300], { pos: [0, 0.45, 0] }))
  } else if (shape === 'rbox') {
    const r = 0.12
    const geo = new THREE.BoxGeometry(0.8, 0.8, 0.8, 16, 16, 16)
    const pos = geo.getAttribute('position')
    const nrm = geo.getAttribute('normal')
    const p = new THREE.Vector3()
    const inner = new THREE.Vector3()
    const h = 0.4 - r
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i)
      inner.set(Math.max(-h, Math.min(h, p.x)), Math.max(-h, Math.min(h, p.y)), Math.max(-h, Math.min(h, p.z)))
      const n = p.clone().sub(inner).normalize()
      p.copy(inner).addScaledVector(n, r)
      pos.setXYZ(i, p.x, p.y, p.z)
      nrm.setXYZ(i, n.x, n.y, n.z)
    }
    g.add(kit.mesh(geo, P.butter[300], { pos: [0, 0.4, 0], rot: [0, 0.5, 0] }))
  } else {
    g.add(kit.mesh(new THREE.TorusKnotGeometry(0.3, 0.1, 200, 24), P.indigo[400], { pos: [0, 0.42, 0] }))
  }
  return g
}
`

/**
 * The street corner: footprint (w x d), height h and placement of each prop. Footprints are the prop's own bounds
 * (used to frame the camera); `rot` is the yaw in degrees.
 */
const STREET = [
  { id: 'kiosk', x: -1.75, z: -0.8, rot: 14, w: 1.5, d: 1.2, h: 1.35 },
  { id: 'lamp', x: -0.5, z: -1.0, rot: 0, w: 0.75, d: 0.35, h: 1.6 },
  { id: 'tree', x: 1.65, z: -0.8, rot: 0, w: 1.4, d: 1.2, h: 1.6 },
  { id: 'bench', x: 0.35, z: 0.55, rot: -9, w: 1.4, d: 0.6, h: 0.95 },
  { id: 'crate', x: 1.9, z: 0.5, rot: 22, w: 0.62, d: 0.62, h: 0.62 },
  { id: 'cone', x: 1.05, z: 1.25, rot: 0, w: 0.52, d: 0.52, h: 0.73 },
  { id: 'plant', x: -0.8, z: 1.15, rot: -15, w: 0.6, d: 0.6, h: 0.95 },
]
// Fixed cameras: the character (50 mm, three-quarter front) and the bust (85 mm, eye level, three-quarter).
const focalToFov = (focal) => (2 * Math.atan(12 / focal) * 180) / Math.PI
const HERO_HEIGHT = 1.75
const polar = (target, az, el, dist) => {
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  return [target[0] + dist * Math.sin(a) * Math.cos(e), target[1] + dist * Math.sin(e), target[2] + dist * Math.cos(a) * Math.cos(e)]
}
const r4 = (n) => Math.round(n * 1e4) / 1e4
function frontCamera({ focal, target, az, el, dist }) {
  return { projection: 'perspective', fov: r4(focalToFov(focal)), position: polar(target, az, el, dist).map(r4), target }
}
const CHARACTER_CAMERA = frontCamera({ focal: 50, target: [0, 0.84, 0], az: 25, el: 6, dist: 4.4 })
const BUST_CAMERA = frontCamera({ focal: 85, target: [0, 0.66, 0], az: -25, el: 2, dist: 5.9 })
const SHAPES_CAMERA = { projection: 'perspective', fov: 30, position: [2.4, 2.6, 6.6], target: [0, 0.35, 0] }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(...a)
  return a.map((n) => n / l)
}

/** Corners of every street prop's footprint box, in world space. */
function streetCorners() {
  const pts = []
  for (const p of STREET) {
    const c = Math.cos((p.rot * Math.PI) / 180)
    const s = Math.sin((p.rot * Math.PI) / 180)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, p.h]) {
      const lx = (sx * p.w) / 2
      const lz = (sz * p.d) / 2
      pts.push([p.x + lx * c + lz * s, y, p.z - lx * s + lz * c])
    }
  }
  return pts
}

/** Camera of the scene cell from the style's fit: the whole street fits with `margin` to spare, centred in the frame. */
function sceneCamera(id) {
  const fit = engine.getStyleFit(id).scene
  // The look's own margin, kept within what still reads on a sheet cell.
  const margin = Math.min(0.12, Math.max(0.02, fit.margin ?? 0.08))
  const ortho = fit.projection === 'orthographic'
  const fov = ortho ? 30 : fit.focalLength ? focalToFov(fit.focalLength) : 30
  const t = Math.tan((fov * Math.PI) / 360)
  const az = (fit.azimuth * Math.PI) / 180
  const el = (fit.elevation * Math.PI) / 180
  const dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)] // target -> camera
  const right = norm(cross([0, 1, 0], dir))
  const up = cross(dir, right)
  const pts = streetCorners()
  let target = [0, 0.55, 0]
  const ratios = (dist) => {
    const cam = [target[0] + dir[0] * dist, target[1] + dir[1] * dist, target[2] + dir[2] * dist]
    const xs = []
    const ys = []
    for (const p of pts) {
      const v = sub(p, cam)
      const depth = ortho ? dist : -dot(v, dir)
      xs.push(dot(v, right) / depth)
      ys.push(dot(v, up) / depth)
    }
    return { xs, ys }
  }
  const dist0 = 6
  let dist = dist0
  for (let pass = 0; pass < 4; pass++) {
    const { xs, ys } = ratios(dist)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    target = target.map((n, i) => n + (right[i] * cx + up[i] * cy) * dist)
    let lo = 1.5
    let hi = 80
    for (let i = 0; i < 40; i++) {
      dist = (lo + hi) / 2
      const q = ratios(dist)
      const ext = Math.max(...q.xs.map(Math.abs), ...q.ys.map(Math.abs))
      if (ext <= t / (1 + margin)) hi = dist
      else lo = dist
    }
    dist = hi
  }
  const position = [target[0] + dir[0] * dist, target[1] + dir[1] * dist, target[2] + dir[2] * dist]
  return { projection: fit.projection, fov: r4(fov), position: position.map(r4), target: target.map(r4) }
}

const transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }

function lookFor(id) {
  const def = engine.getStyleDef(id)
  const look = { style: id }
  if (values.background !== undefined || values.dark !== undefined || def.defaults.background === 'auto') {
    // Styles with an automatic background get the biscuit ground (the renderer's dark default is no backdrop to judge on).
    const color = values.background ?? BISCUIT.color
    const dark = values.dark ?? (values.background !== undefined ? engine.autoDarkTone(color) : BISCUIT.dark)
    look.background = { color, dark }
  }
  let presetParams = {}
  if (values.preset !== undefined) {
    const preset = def.presets?.find((p) => p.id === values.preset)
    if (!preset) {
      console.error(`Style "${id}" has no preset "${values.preset}" in packages/engine/dist (presets: ${(def.presets ?? []).map((p) => p.id).join(', ') || 'none'}; rebuild the engine after adding one)`)
      process.exit(2)
    }
    presetParams = preset.params
  }
  if (values.surfaces !== undefined) look.surfaces = parseJson('surfaces', values.surfaces, (v) => v && typeof v === 'object' && !Array.isArray(v))
  if (values.decals !== undefined) {
    try {
      look.decals = JSON.parse(values.decals)
    } catch (e) {
      fail(`--decals expects JSON: ${e.message}`)
    }
    if (!Array.isArray(look.decals)) fail(`--decals expects a JSON list, got ${values.decals}`)
  }
  const params = { ...presetParams, ...extraParams }
  if (Object.keys(params).length > 0) look.params = params
  return look
}

async function prepareWorkspace() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'zee-style-sheet-'))
  const ws = await cli.runInit({ cwd: tmp })
  const sheet = path.join(ws.objects, 'sheet')
  await fs.mkdir(sheet, { recursive: true })
  const fixture = (name) => fromRoot(`scripts/style-sheet-fixtures/${name}`)
  await fs.writeFile(path.join(sheet, 'shape.model.js'), SHAPE_MODULE)
  for (const m of ['box', 'props', 'bust']) await fs.copyFile(fixture(`${m}.model.js`), path.join(sheet, `${m}.model.js`))
  await fs.copyFile(fromRoot('packages/engine/test/fixtures/checker.glb'), path.join(sheet, 'checker.glb'))
  const hero = JSON.parse(await fs.readFile(fixture('hero.object.json'), 'utf8'))
  const box = JSON.parse(await fs.readFile(fixture('box.object.json'), 'utf8'))

  const modelObject = (name, module, params) => ({
    version: 3,
    id: `sheet-${name}`,
    name,
    mesh: { kind: 'model', module, ...(params ? { params } : {}) },
    transform,
    materials: [],
  })
  const shared = {
    ...Object.fromEntries(['sphere', 'rbox', 'knot'].map((shape) => [shape, modelObject(shape, './shape.model.js', { shape })])),
    ...Object.fromEntries(STREET.map((p) => [p.id, modelObject(p.id, './props.model.js', { prop: p.id })])),
    bust: modelObject('bust', './bust.model.js'),
    hero: { ...hero, id: 'sheet-hero', activeAnimation: 'walk' },
  }
  for (const [name, data] of Object.entries(shared)) {
    const rel = `objects/sheet/${name}.object.json`
    await fs.writeFile(path.join(ws.root, rel), engine.serializeObjectFile(engine.parseObjectFile(data, rel)))
  }

  const targets = {}
  for (const id of styles) {
    const look = lookFor(id)
    const out = {}
    const writeScene = async (name, instances, camera) => {
      const rel = `scenes/sheet-${name}-${id}.scene.json`
      const scene = engine.defaultSceneFile(`sheet-${name}-${id}`, `Sheet ${name} ${id}`)
      scene.instances = instances.map(({ object, x = 0, z = 0, rot = 0, animation }) => ({
        id: object,
        object: `../objects/sheet/${object}.object.json`,
        transform: { position: [x, 0, z], rotation: [0, rot, 0], scale: [1, 1, 1] },
        visible: true,
        ...(animation ? { animation } : {}),
      }))
      scene.camera = { ...scene.camera, ...camera }
      scene.environment = { ...scene.environment, color: look.background?.color ?? BISCUIT.color }
      scene.look = engine.resolveLook(look)
      await fs.writeFile(path.join(ws.root, rel), engine.serializeSceneFile(engine.parseSceneFile(scene, rel)))
      return rel
    }
    const writeObject = async (name, data) => {
      const rel = `objects/sheet/${name}-${id}.object.json`
      const parsed = engine.parseObjectFile({ ...data, id: `sheet-${name}-${id}`, look }, rel)
      await fs.writeFile(path.join(ws.root, rel), engine.serializeObjectFile(parsed))
      return rel
    }

    out.scene = await writeScene('scene', STREET.map((p) => ({ object: p.id, x: p.x, z: p.z, rot: p.rot })), { ...sceneCamera(id), ...cameraOverride })
    out.character = await writeScene('character', [{ object: 'hero', animation: { id: 'walk', offset: 0, speed: 1 } }], CHARACTER_CAMERA)
    out.bust = await writeScene('bust', [{ object: 'bust' }], BUST_CAMERA)
    out.prop = await writeObject('box', { ...box, mesh: { kind: 'model', module: './box.model.js' }, motion: undefined })
    out.glb = await writeObject('checker', {
      version: 3,
      name: 'Checker',
      mesh: { kind: 'glb', src: './checker.glb' },
      transform: { position: [0, 0, 0], rotation: [0, 35, 0], scale: [1, 1, 1] },
      materials: [],
    })
    out.shapes = await writeScene(
      'shapes',
      [['sphere', -1.05], ['rbox', 0], ['knot', 1.05]].map(([object, x]) => ({ object, x })),
      SHAPES_CAMERA,
    )
    targets[id] = out
  }
  return { tmp, ws, targets }
}

// ------------------------------------------------------------------------------------------------
// Rendering and composition
// ------------------------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Retries when Vite reloads the page under the navigation (someone editing sources while the sheet renders). */
async function renderOne(page, base, target, at) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await renderOnce(page, base, target, at)
    } catch (err) {
      if (attempt >= 5 || !/ERR_ABORTED|interrupted by another navigation|Execution context was destroyed|frame was detached/i.test(String(err))) throw err
      await sleep(1000)
    }
  }
}

async function renderOnce(page, base, target, at) {
  const query = new URLSearchParams({ render: target, preset: PRESET })
  if (at !== null) query.set('time', String(at))
  await page.goto(`${base}/?${query}`)
  const deadline = Date.now() + 120_000
  for (;;) {
    const state = await page.evaluate(() => globalThis.__zeeRender)
    if (state?.status === 'error') throw new Error(`${target}: ${state.message}`)
    if (state?.status === 'done') {
      const parts = []
      for (let i = 0; i < state.chunks; i++) parts.push(Buffer.from(await page.evaluate((n) => globalThis.__zeeRenderChunks[n], i), 'base64'))
      return { png: PNG.sync.read(Buffer.concat(parts)), warnings: state.warnings ?? [] }
    }
    if (Date.now() > deadline) throw new Error(`${target}: render did not finish`)
    await sleep(50)
  }
}

/** Area-averaged downscale of `src` into the cell at (ox, oy) of `dst`. */
function blit(src, dst, ox, oy) {
  const sx = src.width / CELL
  const sy = src.height / CELL
  for (let y = 0; y < CELL; y++) {
    const y0 = y * sy
    const y1 = y0 + sy
    for (let x = 0; x < CELL; x++) {
      const x0 = x * sx
      const x1 = x0 + sx
      const acc = [0, 0, 0, 0]
      let wsum = 0
      for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
        const wy = Math.min(y1, yy + 1) - Math.max(y0, yy)
        for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
          const w = wy * (Math.min(x1, xx + 1) - Math.max(x0, xx))
          const i = (yy * src.width + xx) * 4
          for (let k = 0; k < 4; k++) acc[k] += src.data[i + k] * w
          wsum += w
        }
      }
      const o = ((oy + y) * dst.width + ox + x) * 4
      for (let k = 0; k < 4; k++) dst.data[o + k] = Math.round(acc[k] / wsum)
    }
  }
}

/** Stage time of a cell: `--time` when given, else the character mid-stride and 0 (unset) elsewhere. */
const cellTime = (cell) => (time !== null ? time : cell === 'character' ? CHARACTER_TIME : null)

async function main() {
  const { tmp, targets } = await prepareWorkspace()
  const port = await (await importBuilt('packages/cli/dist/headless/browser.js')).findFreePort()
  const dev = await cli.runDev({ cwd: tmp, port })
  const browser = values.browser
    ? await chromium.launch({ executablePath: values.browser, headless: true, args: values.flag ?? [] })
    : await launchChromium({})
  try {
    const page = await browser.newPage()
    let notes = []
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && notes.push(`${m.type()}: ${m.text()}`))
    page.on('pageerror', (e) => notes.push(`pageerror: ${e.message}`))
    const base = dev.url.replace(/\/$/, '')
    await fs.mkdir(outDir, { recursive: true })
    for (const id of styles) {
      const sheet = new PNG({ width: SHEET_W, height: SHEET_H })
      const warnings = new Set()
      notes = []
      for (const [i, cell] of cells.entries()) {
        const { png, warnings: w } = await renderOne(page, base, targets[id][cell], cellTime(cell))
        for (const line of w) warnings.add(line)
        blit(png, sheet, (i % cols) * CELL, Math.floor(i / cols) * CELL)
        if (values['cell-out']) await fs.writeFile(path.join(outDir, `${id}${suffix}-${cell}.png`), PNG.sync.write(png))
      }
      const file = path.join(outDir, `${id}${suffix}.png`)
      await fs.writeFile(file, PNG.sync.write(sheet))
      // Console errors and warnings of this style's pages (the WebGL2 fallback notice aside), next to the sheet.
      const lines = [...new Set(notes)].filter((l) => !/WebGPU is not available|No available adapters|GPU stall due to ReadPixels/.test(l))
      const consoleFile = path.join(outDir, `${id}${suffix}.console.json`)
      if (lines.length > 0) await fs.writeFile(consoleFile, JSON.stringify(lines, null, 2) + '\n')
      else await fs.rm(consoleFile, { force: true })
      console.log(`${id}: ${path.relative(process.cwd(), file)}${warnings.size ? ` (${[...warnings].join('; ')})` : ''}${lines.length ? ` [${lines.length} console lines: ${path.basename(consoleFile)}]` : ''}`)
    }
  } finally {
    await browser.close().catch(() => {})
    await dev.close().catch(() => {})
    await fs.rm(tmp, { recursive: true, force: true })
  }
}

await main()
