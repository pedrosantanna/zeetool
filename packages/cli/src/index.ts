import { parseArgs as nodeParseArgs } from 'node:util'
import { runDev } from './commands/dev.js'
import { runInit } from './commands/init.js'
import { EjectExistsError, runEject } from './commands/eject.js'
import { runValidate } from './commands/validate.js'
import { runStyle, styleIdList } from './commands/style.js'
import { formatIdList, parseExportFormat, parseOptimize, runExport } from './commands/export.js'
import {
  BROWSER_NAMES,
  CAMERA_NAMES,
  ChromiumNotFoundError,
  RenderUsageError,
  presetIdList,
  parseRenderTime,
  runRender,
  type BrowserName,
  type CameraPresetName,
} from './commands/render.js'
import { getRenderPreset, getVideoPreset, type ExportMode } from '@zee-tool/engine'
import { WorkspaceNotFoundError } from './workspace/paths.js'

export const CLI_VERSION = '0.0.0'
export { runInit, runDev, runEject, runValidate, runRender, runExport, runStyle }

export interface ParsedArgs {
  command: 'init' | 'eject' | 'dev' | 'validate' | 'render' | 'export' | 'style' | 'help'
  /** Positionals after the command. */
  args: string[]
  options: Record<string, string | boolean>
}

export function parseArgs(argv: string[]): ParsedArgs {
  const { values, positionals } = nodeParseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      workspace: { type: 'string' },
      port: { type: 'string' },
      open: { type: 'boolean' },
      force: { type: 'boolean' },
      eject: { type: 'boolean' },
      preset: { type: 'string' },
      out: { type: 'string' },
      camera: { type: 'string' },
      software: { type: 'boolean' },
      scene: { type: 'boolean' },
      time: { type: 'string' },
      browser: { type: 'string' },
      duration: { type: 'string' },
      orbit: { type: 'string' },
      fps: { type: 'string' },
      quality: { type: 'string' },
      proportion: { type: 'string' },
      transparent: { type: 'boolean' },
      'max-tris': { type: 'string' },
      'max-texture': { type: 'string' },
      json: { type: 'boolean' },
      format: { type: 'string' },
      optimize: { type: 'string' },
      style: { type: 'string' },
      adapt: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    },
  })
  const cmd = positionals[0]
  const command = cmd === 'init' || cmd === 'eject' || cmd === 'dev' || cmd === 'validate' || cmd === 'render' || cmd === 'export' || cmd === 'style' ? cmd : 'help'
  const options: Record<string, string | boolean> = {}
  for (const [k, v] of Object.entries(values)) if (v !== undefined) options[k] = v
  return { command, args: command === 'help' ? [] : positionals.slice(1), options }
}

const USAGE = `Usage: zee-tool <command> [options]

Commands:
  init   Create a zee/ workspace in the current directory
  dev    Start the Zee Tool app for a workspace
  eject  Copy the app into zee/app/ so you can edit it; dev then serves it
  validate  Check every object file in the workspace
  render <id|path>  Render an object or scene to an image, video or GIF headlessly (needs Chromium)
  style <id|path>   Set the style of an object or scene (look.style; scenes also get the style's camera)
  export <id|path>  Export an object or scene to glb, gltf, obj, stl, ply or usdz headlessly (needs Chromium)

Options:
  --workspace <path>  Workspace folder (dev, validate, render)
  --port <n>          Port, 1-65535 (dev, default 3002)
  --preset <id>       Render preset, e.g. instagram-post, hd, or a video/GIF preset (hd-30, webm-hd, gif-square) (render, required)
  --out <file>        Output file (render, default zee/renders/<id>-<preset>.<ext>; export, default zee/exports/<id>.<ext>)
  --scene             Look the target up as a scene only (render)
  --time <seconds>    Image render: time on the scene timeline (default 0), or into an object's entry/idle motion (render)
  --duration <s>      Video/GIF: 3|5|10 seconds; default the scene timeline, 5 for objects (render)
  --orbit <mode>      Video/GIF: static|turntable (360° around the target over the duration), default static (render)
  --fps <n>           Video/GIF: 30|60, default from the preset (render)
  --quality <q>       Video/GIF: normal|high|max (supersample 1, 2, 4), default normal (render)
  --proportion <r>    Video/GIF: 1:1|4:5|9:16|16:9 (short side 1080, GIF 480), default the preset size (render)
  --transparent       Video/GIF: no background (WebM and GIF only) (render)
  --browser <name>    chromium|chrome, default chromium; chrome uses Google Chrome (render)
  --camera <name>     front|back|left|right|top|bottom|iso (render)
  --software          Use software (SwiftShader) rendering (render)
  --format <id>       Export format: glb|gltf|obj|stl|ply|usdz (export, required)
  --style <id>        Style id, e.g. felt, lowpoly, toon (style, required)
  --adapt             Also write the style's recommended mesh adapt ops into the object (style)
  --dry-run           Print what would change and write nothing (style)
  --optimize <level>  none|web|max, default none (export)
  --max-tris <n>      Triangle budget per object, default from zee.config.ts or 500000 (validate)
  --max-texture <n>   Maximum texture side in px, default from zee.config.ts or 4096 (validate)
  --json              Print {ok, problems, objects, scenes} as JSON (validate)
  --open              Open the browser (dev)
  --force             Overwrite an existing zee/ (init) or zee/app/ (eject)
  --eject             Also eject the app into zee/app/ (init)
`

export async function main(argv: string[]): Promise<number> {
  try {
    let parsed: ParsedArgs
    try {
      parsed = parseArgs(argv)
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err))
      console.error(USAGE)
      return 2
    }
    const { command, options } = parsed
    if (typeof options.port === 'string') {
      const n = Number(options.port)
      if (!/^\d+$/.test(options.port) || !Number.isInteger(n) || n < 1 || n > 65535) {
        console.error(`Invalid --port "${options.port}": expected an integer from 1 to 65535`)
        return 2
      }
    }
    if (command === 'help') {
      console.log(USAGE)
      return 0
    }
    if (command === 'init') {
      const ws = await runInit({
        cwd: process.cwd(),
        force: options.force === true,
        eject: options.eject === true,
      })
      console.log(`Created workspace at ${ws.root}`)
      return 0
    }
    if (command === 'eject') {
      const r = await runEject({
        cwd: process.cwd(),
        workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
        force: options.force === true,
      })
      console.log(`Ejected the app to ${r.root}`)
      return 0
    }
    if (command === 'validate') {
      const limits: { maxTris?: number; maxTexture?: number } = {}
      for (const [flag, key] of [['max-tris', 'maxTris'], ['max-texture', 'maxTexture']] as const) {
        const raw = options[flag]
        if (raw === undefined) continue
        if (typeof raw !== 'string' || !/^\d+$/.test(raw) || Number(raw) < 1) {
          console.error(`Invalid --${flag} "${String(raw)}": expected a positive integer`)
          return 2
        }
        limits[key] = Number(raw)
      }
      const result = await runValidate({
        cwd: process.cwd(),
        workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
        ...limits,
      })
      if (options.json === true) {
        console.log(JSON.stringify({ ok: result.ok, problems: result.problems, objects: result.objects, scenes: result.scenes }))
        return result.ok ? 0 : 2
      }
      for (const p of result.problems) console.error(`${p.path}: ${p.message}`)
      if (!result.ok) return 2
      console.log(`OK: ${result.objects} objects, ${result.scenes} scenes`)
      return 0
    }
    if (command === 'render') {
      const target = parsed.args[0]
      if (target === undefined) {
        console.error('Missing <id|path>. Usage: zee-tool render <id|path> --preset <id>')
        return 2
      }
      const presetId = options.preset
      if (typeof presetId !== 'string') {
        console.error(`Missing --preset. Valid presets: ${presetIdList()}`)
        return 2
      }
      if (!getRenderPreset(presetId) && !getVideoPreset(presetId)) {
        console.error(`Unknown preset "${presetId}". Valid presets: ${presetIdList()}`)
        return 2
      }
      const camera = options.camera
      if (typeof camera === 'string' && !(CAMERA_NAMES as readonly string[]).includes(camera)) {
        console.error(`Unknown camera "${camera}". Valid cameras: ${CAMERA_NAMES.join(', ')}`)
        return 2
      }
      const browser = options.browser
      if (typeof browser === 'string' && !(BROWSER_NAMES as readonly string[]).includes(browser)) {
        console.error(`Unknown browser "${browser}". Valid browsers: ${BROWSER_NAMES.join(', ')}`)
        return 2
      }
      const time = typeof options.time === 'string' ? parseRenderTime(options.time) : undefined
      const str = (k: string) => (typeof options[k] === 'string' ? (options[k] as string) : undefined)
      const num = (k: string) => (str(k) === undefined ? undefined : Number(str(k)))
      // Values are checked by runRender (exportModeProblems), which reports a usage error.
      const mode = {
        duration: num('duration'),
        camera: str('orbit'),
        fps: num('fps'),
        quality: str('quality'),
        proportion: str('proportion'),
        transparent: options.transparent === true ? true : undefined,
      } as ExportMode
      const r = await runRender({
        cwd: process.cwd(),
        workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
        target,
        preset: presetId,
        out: typeof options.out === 'string' ? options.out : undefined,
        camera: typeof camera === 'string' ? (camera as CameraPresetName) : undefined,
        software: options.software === true,
        scene: options.scene === true,
        time,
        mode,
        browser: typeof browser === 'string' ? (browser as BrowserName) : undefined,
        log: (line) => console.error(line),
      })
      for (const w of r.warnings) console.error(`warning: ${w}`)
      console.log(`Rendered ${r.file} (${r.width}×${r.height}${r.frames !== undefined ? `, ${r.frames} frames` : ''})`)
      return 0
    }
    if (command === 'style') {
      const target = parsed.args[0]
      if (target === undefined) {
        console.error('Missing <id|path>. Usage: zee-tool style <id|path> --style <id> [--adapt] [--dry-run]')
        return 2
      }
      if (typeof options.style !== 'string') {
        console.error(`Missing --style. Valid styles: ${styleIdList()}`)
        return 2
      }
      const r = await runStyle({
        cwd: process.cwd(),
        workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
        target,
        style: options.style,
        adapt: options.adapt === true,
        dryRun: options['dry-run'] === true,
      })
      console.log(`${r.written ? 'Updated' : r.changes.length === 0 ? 'Unchanged' : 'Dry run, would update'} ${r.path} (${r.kind}, style ${r.style})`)
      for (const c of r.changes) console.log(`  ${c}`)
      for (const n of r.notes) console.log(`  note: ${n}`)
      return 0
    }
    if (command === 'export') {
      const target = parsed.args[0]
      if (target === undefined) {
        console.error(`Missing <id|path>. Usage: zee-tool export <id|path> --format <${formatIdList().split(', ').join('|')}>`)
        return 2
      }
      const format = parseExportFormat(typeof options.format === 'string' ? options.format : undefined)
      const optimize = parseOptimize(typeof options.optimize === 'string' ? options.optimize : undefined)
      const r = await runExport({
        cwd: process.cwd(),
        workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
        target,
        format,
        optimize,
        out: typeof options.out === 'string' ? options.out : undefined,
        scene: options.scene === true,
        software: options.software === true,
      })
      for (const w of r.warnings) console.error(`warning: ${w}`)
      console.log(`Exported ${r.file} (${r.bytes} bytes)`)
      return 0
    }
    const { url } = await runDev({
      cwd: process.cwd(),
      workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
      port: typeof options.port === 'string' ? Number(options.port) : undefined,
      open: options.open === true,
    })
    console.log(`Zee Tool running at ${url}`)
    return 0 // the dev server keeps the process alive until interrupted
  } catch (err) {
    if (err instanceof WorkspaceNotFoundError || err instanceof EjectExistsError || err instanceof RenderUsageError || err instanceof ChromiumNotFoundError) {
      console.error(err.message)
      return 2
    }
    console.error(err instanceof Error ? err.message : String(err))
    return 1
  }
}
