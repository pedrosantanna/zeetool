/// <reference types="vite/client" />
import {
  SchemaError,
  ZEE_HMR_EVENT,
  ZEE_HTTP_PREFIX,
  parseObjectFile,
  serializeObjectFile,
  type ObjectFile,
  type WorkspaceEvent,
  type WorkspaceIndex,
} from '@zee-tool/engine'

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

export async function fetchObject(path: string): Promise<ObjectFile> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`)
  if (res.status === 404) throw new NotFoundError(`${path}: not found`)
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new SchemaError(path, [{ path: '', message: 'invalid JSON' }])
  }
  return parseObjectFile(json, path)
}

export async function saveObject(path: string, file: ObjectFile): Promise<void> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`, {
    method: 'PUT',
    body: serializeObjectFile(file),
  })
  if (res.status === 422) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new SchemaError(path, [{ path: '', message: body?.error ?? 'invalid object file' }])
  }
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status}`)
}

/** Raw text of a workspace file; `null` when it does not exist. */
export async function fetchText(path: string): Promise<string | null> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  return res.text()
}

/** PUT text as is (the server validates and canonicalizes object files). */
export async function saveText(path: string, text: string): Promise<void> {
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encodePath(path)}`, { method: 'PUT', body: text })
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status}`)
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

export function subscribe(cb: (e: WorkspaceEvent) => void): () => void {
  const hot = import.meta.hot
  if (!hot) return () => {}
  hot.on(ZEE_HMR_EVENT, cb)
  return () => hot.off(ZEE_HMR_EVENT, cb)
}
