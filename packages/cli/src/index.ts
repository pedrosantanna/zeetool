import { parseArgs as nodeParseArgs } from 'node:util'
import { runDev } from './commands/dev.js'
import { runInit } from './commands/init.js'
import { runValidate } from './commands/validate.js'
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
import { getRenderPreset, getVideoPreset } from '@zee-tool/engine'
import { WorkspaceNotFoundError } from './workspace/paths.js'

export const CLI_VERSION = '0.0.0'
export { runInit, runDev, runValidate, runRender }

export interface ParsedArgs {
  command: 'init' | 'dev' | 'validate' | 'render' | 'help'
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
      'max-tris': { type: 'string' },
      'max-texture': { type: 'string' },
      json: { type: 'boolean' },
    },
  })
  const cmd = positionals[0]
  const command = cmd === 'init' || cmd === 'dev' || cmd === 'validate' || cmd === 'render' ? cmd : 'help'
  const options: Record<string, string | boolean> = {}
  for (const [k, v] of Object.entries(values)) if (v !== undefined) options[k] = v
  return { command, args: command === 'help' ? [] : positionals.slice(1), options }
}

const USAGE = `Usage: zee-tool <command> [options]

Commands:
  init   Create a zee/ workspace in the current directory
  dev    Start the Zee Tool app for a workspace
  validate  Check every object file in the workspace
  render <id|path>  Render an object or scene to an image, video or GIF headlessly (needs Chromium)

Options:
  --workspace <path>  Workspace folder (dev, validate, render)
  --port <n>          Port, 1-65535 (dev, default 3002)
  --preset <id>       Render preset, e.g. instagram-post, hd; video/GIF presets (hd-30, gif-square) need a scene (render, required)
  --out <file>        Output file (render, default zee/renders/<id>-<preset>.<ext>)
  --scene             Look the target up as a scene only (render)
  --time <seconds>    Time on the scene timeline for an image render, default 0 (render)
  --browser <name>    chromium|chrome, default chromium; chrome uses Google Chrome (render)
  --camera <name>     front|back|left|right|top|bottom|iso (render)
  --software          Use software (SwiftShader) rendering (render)
  --max-tris <n>      Triangle budget per object, default 500000 (validate)
  --max-texture <n>   Maximum texture side in px, default 4096 (validate)
  --json              Print {ok, problems, objects, scenes} as JSON (validate)
  --open              Open the browser (dev)
  --force             Overwrite an existing zee/ (init)
  --eject             Reserved for a later phase (init)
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
        browser: typeof browser === 'string' ? (browser as BrowserName) : undefined,
        log: (line) => console.error(line),
      })
      console.log(`Rendered ${r.file} (${r.width}×${r.height}${r.frames !== undefined ? `, ${r.frames} frames` : ''})`)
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
    if (err instanceof WorkspaceNotFoundError || err instanceof RenderUsageError || err instanceof ChromiumNotFoundError) {
      console.error(err.message)
      return 2
    }
    console.error(err instanceof Error ? err.message : String(err))
    return 1
  }
}
