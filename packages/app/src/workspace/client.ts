/// <reference types="vite/client" />
import {
  SchemaError,
  ZEE_HMR_EVENT,
  ZEE_HTTP_PREFIX,
  parseObjectFile,
  parseSceneFile,
  serializeObjectFile,
  serializeSceneFile,
  type ObjectFile,
  type SceneFile,
  type WorkspaceEvent,
  type WorkspaceIndex,
} from '@zee-tool/engine'
import type { ConfigResponse } from '../extend/loadConfig'

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFoundError'
  }
}

function encodePath(p: string): string {
  return p.split('/').map(encodeURIComponent).join('/')
}

export async function fetchIndex(): Promise<WorkspaceIndex> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/index`)
  if (!res.ok) throw new Error(`GET ${ZEE_HTTP_PREFIX}/index failed: ${res.status}`)
  return (await res.json()) as WorkspaceIndex
}

/** The validated `zee.config.ts` (served by the dev server). */
export async function fetchConfig(): Promise<ConfigResponse> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/config`)
  if (!res.ok) throw new Error(`GET ${ZEE_HTTP_PREFIX}/config failed: ${res.status}`)
  return (await res.json()) as ConfigResponse
}

async function fetchJsonFile<F>(path: string, parse: (json: unknown, path: string) => F): Promise<F> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`)
  if (res.status === 404) throw new NotFoundError(`${path}: not found`)
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new SchemaError(path, [{ path: '', message: 'invalid JSON' }])
  }
  return parse(json, path)
}

/** The text the server stored, from a PUT answer (`{ text }`); the sent text when the body is empty or not JSON. */
async function storedText(res: Response, sent: string): Promise<string> {
  const raw = await res.text().catch(() => '')
  if (!raw) return sent
  try {
    const body = JSON.parse(raw) as { text?: unknown }
    return typeof body.text === 'string' ? body.text : sent
  } catch {
    return sent
  }
}

async function saveJsonFile(path: string, text: string, what: string): Promise<string> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`, { method: 'PUT', body: text })
  if (res.status === 422) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new SchemaError(path, [{ path: '', message: body?.error ?? `invalid ${what} file` }])
  }
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status}`)
  return storedText(res, text)
}

export function fetchObject(path: string): Promise<ObjectFile> {
  return fetchJsonFile(path, parseObjectFile)
}

/** Resolves to the text the server stored. */
export function saveObject(path: string, file: ObjectFile): Promise<string> {
  return saveJsonFile(path, serializeObjectFile(file), 'object')
}

export function fetchScene(path: string): Promise<SceneFile> {
  return fetchJsonFile(path, parseSceneFile)
}

/** Resolves to the text the server stored. */
export function saveScene(path: string, file: SceneFile): Promise<string> {
  return saveJsonFile(path, serializeSceneFile(file), 'scene')
}

/** Raw text of a workspace file; `null` when it does not exist. */
export async function fetchText(path: string): Promise<string | null> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  return res.text()
}

/** PUT text as is (the server validates and canonicalizes object files). Resolves to the text the server stored. */
export async function saveText(path: string, text: string): Promise<string> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`, { method: 'PUT', body: text })
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status}`)
  return storedText(res, text)
}

/** PUT binary data byte for byte (renders). */
export async function saveBinary(path: string, blob: Blob): Promise<void> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`, { method: 'PUT', body: await blob.arrayBuffer() })
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status}`)
}

/** URL of a file referenced (relative) from an object file, e.g. its glb. */
export function assetUrl(objectPath: string, rel: string): string {
  const segments = objectPath.split('/').slice(0, -1)
  for (const part of rel.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') segments.pop()
    else segments.push(part)
  }
  return `${ZEE_HTTP_PREFIX}/asset/${encodePath(segments.join('/'))}`
}

/** Directory URL the object's relative `mesh.src` resolves against (served through /__zee/asset/...). */
export function objectBaseUrl(objectPath: string): string {
  const dir = assetUrl(objectPath, '.')
  return new URL(dir.endsWith('/') ? dir : `${dir}/`, globalThis.location.origin).href
}

export function subscribe(cb: (e: WorkspaceEvent) => void): () => void {
  const hot = import.meta.hot
  if (!hot) return () => {}
  hot.on(ZEE_HMR_EVENT, cb)
  return () => hot.off(ZEE_HMR_EVENT, cb)
}
