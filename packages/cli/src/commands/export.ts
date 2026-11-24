import fsp from 'node:fs/promises'
import path from 'node:path'
import { EXPORT_FORMATS, exportFileName, isExportFormat, type ExportFormat } from '@zee-tool/engine'
import { ChromiumNotFoundError, findFreePort, launchChromium } from '../headless/browser.js'
import { buildIndex, resolveWorkspace } from '../workspace/paths.js'
import { runDev } from './dev.js'
import { RenderUsageError, resolveTarget } from './render.js'

export { ChromiumNotFoundError }

export const OPTIMIZE_LEVELS = ['none', 'web', 'max'] as const
export type OptimizeLevel = (typeof OPTIMIZE_LEVELS)[number]

export interface ExportOptions {
  cwd: string
  workspace?: string
  target: string
  format: string
  optimize?: string
  out?: string
  /** Treat the target as a scene. */
  scene?: boolean
  software?: boolean
  chromiumPath?: string
}

export interface ExportOutcome {
  file: string
  bytes: number
  warnings: string[]
}

type ZeeRenderState =
  | { status: 'pending' }
  | { status: 'done'; chunks: number; mime: string; warnings?: string[] }
  | { status: 'error'; message: string }

export function formatIdList(): string {
  return EXPORT_FORMATS.map((f) => f.id).join(', ')
}

export function parseExportFormat(text: string | undefined): ExportFormat {
  if (text === undefined) throw new RenderUsageError(`Missing --format. Valid formats: ${formatIdList()}`)
  if (!isExportFormat(text)) throw new RenderUsageError(`Unknown format "${text}". Valid formats: ${formatIdList()}`)
  return text
}

export function parseOptimize(text: string | undefined): OptimizeLevel {
  if (text === undefined) return 'none'
  if (!(OPTIMIZE_LEVELS as readonly string[]).includes(text)) {
    throw new RenderUsageError(`Unknown optimize level "${text}". Valid levels: ${OPTIMIZE_LEVELS.join(', ')}`)
  }
  return text as OptimizeLevel
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Exports an object or scene headlessly (needs Chromium). The file is written only after the whole
 * export succeeded, so a failure never leaves a partial file. Warnings come back in the outcome.
 */
export async function runExport(opts: ExportOptions): Promise<ExportOutcome> {
  const format = parseExportFormat(opts.format)
  const optimize = parseOptimize(opts.optimize)
  const ws = resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const target = resolveTarget(ws, index, opts.target, opts.cwd, opts.scene === true)
  const out = opts.out ? path.resolve(opts.cwd, opts.out) : path.join(ws.root, 'exports', exportFileName(target.id, format))

  const port = await findFreePort()
  const dev = await runDev({ cwd: opts.cwd, workspace: opts.workspace, port, open: false })
  try {
    const query = new URLSearchParams({ render: target.path, export: format, optimize })
    const url = `${dev.url.replace(/\/$/, '')}/?${query.toString()}`
    const browser = await launchChromium({ chromiumPath: opts.chromiumPath, software: opts.software })
    let bytes: Buffer
    let warnings: string[]
    try {
      const page = await browser.newPage()
      await page.goto(url)
      const deadline = Date.now() + 120_000
      for (;;) {
        const state = (await page.evaluate(
          () => (globalThis as unknown as { __zeeRender?: unknown }).__zeeRender,
        )) as ZeeRenderState | undefined
        if (state?.status === 'error') throw new Error(state.message)
        if (state?.status === 'done') {
          const parts: Buffer[] = []
          for (let i = 0; i < state.chunks; i++) {
            const chunk = await page.evaluate(
              (n) => (globalThis as unknown as { __zeeRenderChunks: string[] }).__zeeRenderChunks[n]!,
              i,
            )
            parts.push(Buffer.from(chunk, 'base64'))
          }
          bytes = Buffer.concat(parts)
          warnings = state.warnings ?? []
          break
        }
        if (Date.now() > deadline) throw new Error('Export did not finish')
        await sleep(50)
      }
    } finally {
      await browser.close().catch(() => {})
    }
    await fsp.mkdir(path.dirname(out), { recursive: true })
    await fsp.writeFile(out, bytes)
    return { file: out, bytes: bytes.length, warnings }
  } finally {
    await dev.close().catch(() => {})
  }
}
