import net from 'node:net'
import { chromium, type Browser } from 'playwright-core'

export class ChromiumNotFoundError extends Error {
  constructor(message = 'Chromium not found. Run `npx playwright install chromium` or set ZEE_CHROMIUM_PATH.') {
    super(message)
    this.name = 'ChromiumNotFoundError'
  }
}

/** Binds a server to port 0, reads the assigned port and releases it. */
export function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => (port > 0 ? resolve(port) : reject(new Error('Could not find a free port'))))
    })
  })
}

export interface LaunchOptions {
  chromiumPath?: string
  software?: boolean
  /** Use an installed browser channel (Google Chrome) instead of the bundled Chromium. */
  channel?: 'chrome'
}

export async function launchChromium(opts: LaunchOptions = {}): Promise<Browser> {
  try {
    return await chromium.launch({
      headless: true,
      ...(opts.channel
        ? { channel: opts.channel }
        : { executablePath: opts.chromiumPath ?? process.env.ZEE_CHROMIUM_PATH ?? undefined }),
      args: [
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
        ...(opts.software || process.env.CI ? ['--use-angle=swiftshader'] : []),
      ],
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (message.includes("Executable doesn't exist")) {
      throw new ChromiumNotFoundError(
        opts.channel ? 'Google Chrome not found. Install Chrome or use --browser chromium.' : undefined,
      )
    }
    throw err
  }
}
