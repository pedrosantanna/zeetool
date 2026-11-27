// Open documents of the session: the kind union, the state of one file and the tab order rules.
// Node-safe: no React, no DOM, no three/webgpu.
import {
  OBJECT_FILE_SUFFIX,
  SCENE_FILE_SUFFIX,
  SchemaError,
  parseObjectFile,
  parseSceneFile,
  serializeObjectFile,
  serializeSceneFile,
} from '@zee-tool/engine'
import type { ZeeDocument } from '../bridge/types'

/** The pinned Home document: always first, never closed, active when `activePath` is this id. */
export const HOME_PATH = '__home__'

export type DocumentKind = ZeeDocument['kind']
export type DocumentFile = ZeeDocument['file']

export type DocumentState<F> =
  | { status: 'loading' }
  | { status: 'ready'; file: F; text: string }
  | { status: 'error'; kind: 'schema' | 'not-found' | 'other'; message: string }

export interface OpenDocument {
  path: string
  kind: DocumentKind
  state: DocumentState<DocumentFile>
  projection: 'perspective' | 'orthographic'
}

/** 8B.13 extends this with look files. `null` for a path the session cannot hold. */
export function kindOf(path: string): DocumentKind | null {
  if (path.endsWith(OBJECT_FILE_SUFFIX)) return 'object'
  if (path.endsWith(SCENE_FILE_SUFFIX)) return 'scene'
  return null
}

export function serializeDocument(kind: DocumentKind, file: DocumentFile): string {
  return kind === 'object' ? serializeObjectFile(file as never) : serializeSceneFile(file as never)
}

/** Parses a file's text; never throws: a bad file is an `error` state. */
export function parseDocumentText(kind: DocumentKind, path: string, text: string): DocumentState<DocumentFile> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { status: 'error', kind: 'schema', message: `${path}: invalid JSON` }
  }
  try {
    const file = kind === 'object' ? parseObjectFile(json, path) : parseSceneFile(json, path)
    return { status: 'ready', file, text }
  } catch (err) {
    if (err instanceof SchemaError) return { status: 'error', kind: 'schema', message: err.message }
    return { status: 'error', kind: 'other', message: err instanceof Error ? err.message : String(err) }
  }
}

/** The path active after closing `path`: its right neighbour, else its left one, else Home. */
export function activeAfterClose(docs: readonly OpenDocument[], activePath: string | null, closing: string): string {
  const idx = docs.findIndex((d) => d.path === closing)
  if (idx < 0) return activePath ?? HOME_PATH
  if (activePath !== closing) return activePath ?? HOME_PATH
  const rest = docs.filter((_, i) => i !== idx)
  return rest[idx]?.path ?? rest[idx - 1]?.path ?? HOME_PATH
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}
