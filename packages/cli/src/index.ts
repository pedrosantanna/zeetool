import { parseArgs as nodeParseArgs } from 'node:util'
import { runDev } from './commands/dev.js'
import { runInit } from './commands/init.js'
import { WorkspaceNotFoundError } from './workspace/paths.js'

export const CLI_VERSION = '0.0.0'
export { runInit, runDev }

export interface ParsedArgs {
  command: 'init' | 'dev' | 'help'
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
    },
  })
  const cmd = positionals[0]
  const command = cmd === 'init' || cmd === 'dev' ? cmd : 'help'
  const options: Record<string, string | boolean> = {}
  for (const [k, v] of Object.entries(values)) if (v !== undefined) options[k] = v
  return { command, options }
}

const USAGE = `Usage: zee-tool <command> [options]

Commands:
  init   Create a zee/ workspace in the current directory
  dev    Start the Zee Tool app for a workspace

Options:
  --workspace <path>  Workspace folder (dev)
  --port <n>          Port (dev, default 3002)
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
    const { url } = await runDev({
      cwd: process.cwd(),
      workspace: typeof options.workspace === 'string' ? options.workspace : undefined,
      port: typeof options.port === 'string' ? Number(options.port) : undefined,
      open: options.open === true,
    })
    console.log(`Zee Tool running at ${url}`)
    return 0 // the dev server keeps the process alive until interrupted
  } catch (err) {
    if (err instanceof WorkspaceNotFoundError) {
      console.error(err.message)
      return 2
    }
    console.error(err instanceof Error ? err.message : String(err))
    return 1
  }
}
