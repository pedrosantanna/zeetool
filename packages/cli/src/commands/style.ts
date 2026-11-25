import fs from 'node:fs'
import path from 'node:path'
import {
  focalToFov,
  getStyleDef,
  getStyleFit,
  normalizeStyleId,
  parseObjectFile,
  parseSceneFile,
  resolveLook,
  serializeObjectFile,
  serializeSceneFile,
  STYLE_IDS,
} from '@zee-tool/engine'
import type { AdaptOp, Look, StyleId, WorkspacePaths } from '@zee-tool/engine'
import { buildIndex, resolveWorkspace } from '../workspace/paths.js'
import { RenderUsageError, resolveTarget } from './render.js'

export interface StyleOptions {
  cwd: string
  workspace?: string | WorkspacePaths
  /** Object or scene id, or a path. */
  target: string
  style: string
  /** Also write the style's recommended `adapt` ops (objects). */
  adapt?: boolean
  /** Print the changes and write nothing. */
  dryRun?: boolean
}

export interface StyleOutcome {
  kind: 'object' | 'scene'
  /** Path relative to the workspace root. */
  path: string
  style: StyleId
  /** Human-readable changes, one per line (`field: before -> after`). */
  changes: string[]
  written: boolean
  /** Things worth knowing that were not changed. */
  notes: string[]
}

const show = (v: unknown): string => (v === undefined ? '(none)' : JSON.stringify(v))

/** Lines `path: before -> after` for every leaf that differs between two JSON values. */
export function diffJson(before: unknown, after: unknown, at = ''): string[] {
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
  if (isObj(before) && isObj(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    return keys.flatMap((k) => diffJson(before[k], after[k], at ? `${at}.${k}` : k))
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [`${at}: ${show(before)} -> ${show(after)}`]
}

export function styleIdList(): string {
  return STYLE_IDS.join(', ')
}

/** Camera of a scene for a style's fit: projection, fov from the focal length, direction by azimuth/elevation, distance and target kept. */
export function fitCamera<T extends { projection: string; fov: number; position: [number, number, number]; target: [number, number, number] }>(camera: T, style: StyleId): T {
  const fit = getStyleFit(style).scene
  const t = camera.target
  const d = Math.hypot(camera.position[0] - t[0], camera.position[1] - t[1], camera.position[2] - t[2])
  const dist = d > 1e-3 ? d : 5
  const az = (fit.azimuth * Math.PI) / 180
  const el = (fit.elevation * Math.PI) / 180
  const r = (n: number) => Math.round(n * 1e4) / 1e4
  return {
    ...camera,
    projection: fit.projection,
    fov: fit.projection === 'perspective' && fit.focalLength ? r(focalToFov(fit.focalLength)) : camera.fov,
    position: [r(t[0] + dist * Math.sin(az) * Math.cos(el)), r(t[1] + dist * Math.sin(el)), r(t[2] + dist * Math.cos(az) * Math.cos(el))],
  }
}

/** Sets `look.style` of an object or scene (and the recommended camera of a scene, the recommended `adapt` ops of an object with `adapt`). */
export async function runStyle(opts: StyleOptions): Promise<StyleOutcome> {
  const id = normalizeStyleId(opts.style)
  if (!id) throw new RenderUsageError(`Unknown style "${opts.style}". Valid styles: ${styleIdList()}`)
  const ws =
    opts.workspace !== undefined && typeof opts.workspace !== 'string' ? opts.workspace : resolveWorkspace(opts.cwd, opts.workspace)
  const index = await buildIndex(ws)
  const target = resolveTarget(ws, index, opts.target, opts.cwd)
  const file = path.join(ws.root, target.path)
  const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
  const fit = getStyleFit(id)
  const notes: string[] = []
  const withStyle = (look: Look | undefined): Look => {
    const base = look ?? resolveLook({})
    const changed = normalizeStyleId(base.style) !== id
    const { params, ...rest } = base
    if (changed && params && Object.keys(params).length > 0) notes.push(`look.params of ${base.style} dropped (they belong to the old style)`)
    return { ...rest, style: id, ...(!changed && params ? { params } : {}) }
  }

  let before: unknown
  let after: unknown
  let text: string
  if (target.kind === 'object') {
    const parsed = parseObjectFile(raw, target.path)
    const next = { ...parsed, look: withStyle(parsed.look) }
    if (opts.adapt === true) next.adapt = fit.adapt.map((o) => ({ ...o })) as AdaptOp[]
    else if (fit.adapt.length > 0) notes.push(`recommended adapt ops not written (use --adapt): ${fit.adapt.map((o) => o.op).join(', ')}`)
    before = { look: parsed.look, adapt: parsed.adapt }
    after = { look: next.look, adapt: next.adapt }
    text = serializeObjectFile(next)
  } else {
    const parsed = parseSceneFile(raw, target.path)
    const next = { ...parsed, look: withStyle(parsed.look), camera: fitCamera(parsed.camera, id) }
    before = { look: parsed.look, camera: parsed.camera }
    after = { look: next.look, camera: next.camera }
    text = serializeSceneFile(next)
    if (opts.adapt === true) {
      const objects = [...new Set(parsed.instances.map((i) => i.object))]
      notes.push(`--adapt writes object files: run \`zee-tool style <object> --style ${id} --adapt\` for ${objects.join(', ')}`)
    }
  }
  const changes = diffJson(before, after)
  const written = opts.dryRun !== true && changes.length > 0
  if (written) fs.writeFileSync(file, text)
  if (id !== 'source') notes.push(`${getStyleDef(id).label}: render with \`zee-tool render ${target.id} --preset <id>\` and compare with docs/media/styles/`)
  return { kind: target.kind, path: target.path, style: id, changes, written, notes }
}
