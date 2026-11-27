import { promises as fsp } from 'node:fs'
import { createRequire } from 'node:module'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import chokidar, { type FSWatcher } from 'chokidar'
import type { Plugin } from 'vite'
import {
  MODEL_MODULE_SUFFIX,
  OBJECT_FILE_SUFFIX,
  SCENE_FILE_SUFFIX,
  SchemaError,
  ZEE_HMR_EVENT,
  ZEE_HTTP_PREFIX,
  parseObjectFile,
  parseSceneFile,
  serializeObjectFile,
  serializeSceneFile,
  type WorkspaceEvent,
  type WorkspacePaths,
} from '@zee-tool/engine'
import { loadConfig } from '../extend/loadConfig.js'
import { buildIndex } from './workspaceIndex.js'

const CONTENT_TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ts': 'text/javascript',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.hdr': 'image/vnd.radiance',
}

const DEBOUNCE_MS = 50

function send(res: ServerResponse, status: number, body?: string, type?: string): void {
  res.statusCode = status
  if (type) res.setHeader('Content-Type', type)
  res.end(body)
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/** Resolves a URL path tail to an absolute path inside root, or null if it escapes root. */
function resolveInside(root: string, encoded: string): string | null {
  let rel: string
  try {
    rel = decodeURIComponent(encoded)
  } catch {
    return null
  }
  if (rel.includes('\0')) return null
  const abs = path.resolve(root, rel)
  const base = path.resolve(root)
  if (abs === base || !abs.startsWith(base + path.sep)) return null
  return abs
}

async function atomicWrite(file: string, content: string | Buffer): Promise<void> {
  await fsp.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}`
  await fsp.writeFile(tmp, content)
  await fsp.rename(tmp, file)
}

/** True when the request carries an Origin whose host differs from the Host header. */
function isCrossOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  if (origin === undefined) return false
  try {
    return new URL(origin).host !== req.headers.host
  } catch {
    return true
  }
}

function engineAssetsRoot(): string {
  const pkg = createRequire(import.meta.url).resolve('@zee-tool/engine/package.json')
  return path.join(path.dirname(pkg), 'assets')
}

function toEvent(kind: string, file: string, root: string): WorkspaceEvent {
  if (file.endsWith(OBJECT_FILE_SUFFIX)) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (kind === 'add' || kind === 'change') return { type: 'object-changed', path: rel }
    if (kind === 'unlink') return { type: 'object-removed', path: rel }
  }
  if (file.endsWith(SCENE_FILE_SUFFIX)) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (kind === 'add' || kind === 'change') return { type: 'scene-changed', path: rel }
    if (kind === 'unlink') return { type: 'scene-removed', path: rel }
  }
  if (file.endsWith(MODEL_MODULE_SUFFIX) && (kind === 'add' || kind === 'change' || kind === 'unlink')) {
    // Served like *.tsl.js through /__zee/asset; the app reloads the objects built from it.
    return { type: 'model-changed', path: path.relative(root, file).split(path.sep).join('/') }
  }
  return { type: 'index-changed' }
}

export function workspacePlugin(ws: WorkspacePaths): Plugin {
  let watcher: FSWatcher | null = null
  const timers = new Map<string, NodeJS.Timeout>()

  return {
    name: 'zee-workspace',
    configureServer(server) {
      const filePrefix = `${ZEE_HTTP_PREFIX}/file/`
      const assetPrefix = `${ZEE_HTTP_PREFIX}/asset/`
      const builtinPrefix = `${ZEE_HTTP_PREFIX}/builtin/`

      server.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!
        if (!url.startsWith(ZEE_HTTP_PREFIX + '/')) return next()
        if (isCrossOrigin(req)) return send(res, 403)
        try {
          if (req.method === 'GET' && url === `${ZEE_HTTP_PREFIX}/index`) {
            return send(res, 200, JSON.stringify(await buildIndex(ws)), 'application/json')
          }
          if (req.method === 'GET' && url === `${ZEE_HTTP_PREFIX}/config`) {
            return send(res, 200, JSON.stringify(await loadConfig(server, ws.config, ws.root)), 'application/json')
          }
          const isFile = url.startsWith(filePrefix)
          const isAsset = url.startsWith(assetPrefix)
          const isBuiltin = url.startsWith(builtinPrefix)
          if (!isFile && !isAsset && !isBuiltin) return send(res, 404)
          const prefix = isFile ? filePrefix : isAsset ? assetPrefix : builtinPrefix
          const tail = url.slice(prefix.length)
          const abs = resolveInside(isBuiltin ? engineAssetsRoot() : ws.root, tail)

          if (req.method === 'GET') {
            if (!abs) return send(res, 404)
            let data: Buffer
            try {
              data = await fsp.readFile(abs)
            } catch {
              return send(res, 404)
            }
            res.statusCode = 200
            res.setHeader('Content-Type', CONTENT_TYPES[path.extname(abs).toLowerCase()] ?? 'application/octet-stream')
            return void res.end(data)
          }

          if (req.method === 'PUT' && isFile) {
            if (!abs) return send(res, 400)
            const body = await readBody(req)
            let content: string | Buffer = body
            const isObject = abs.endsWith(OBJECT_FILE_SUFFIX)
            if (isObject || abs.endsWith(SCENE_FILE_SUFFIX)) {
              try {
                const json: unknown = JSON.parse(body.toString('utf8'))
                content = isObject
                  ? serializeObjectFile(parseObjectFile(json, tail))
                  : serializeSceneFile(parseSceneFile(json, tail))
              } catch (err) {
                if (err instanceof SyntaxError || err instanceof SchemaError) {
                  return send(res, 422, JSON.stringify({ error: err.message }), 'application/json')
                }
                throw err
              }
            }
            await atomicWrite(abs, content)
            // A JSON document answers with the text it stored (the canonical form), so a client
            // keeps history against the file's real text; other bodies are stored as is.
            if (typeof content === 'string') return send(res, 200, JSON.stringify({ text: content }), 'application/json')
            return send(res, 204)
          }
          return send(res, 405)
        } catch (err) {
          return send(res, 500, JSON.stringify({ error: (err as Error).message }), 'application/json')
        }
      })

      const emit = (kind: string, file: string): void => {
        const event = toEvent(kind, file, ws.root)
        const key = event.type === 'index-changed' ? `index:${file}` : `${event.type}:${event.path}`
        clearTimeout(timers.get(key))
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key)
            server.ws.send({ type: 'custom', event: ZEE_HMR_EVENT, data: event })
          }, DEBOUNCE_MS),
        )
      }

      watcher = chokidar.watch(ws.root, {
        ignoreInitial: true,
        ignored: [/node_modules/, ws.renders, /\.tmp-\d+$/],
      })
      for (const kind of ['add', 'change', 'unlink', 'addDir', 'unlinkDir'] as const) {
        watcher.on(kind, (file: string) => emit(kind, file))
      }

      server.httpServer?.once('close', () => void closeWatcher())
    },
    async closeBundle() {
      await closeWatcher()
    },
  }

  async function closeWatcher(): Promise<void> {
    for (const t of timers.values()) clearTimeout(t)
    timers.clear()
    const w = watcher
    watcher = null
    await w?.close()
  }
}
