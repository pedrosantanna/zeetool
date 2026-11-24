import { useCallback, useEffect, useRef, useState } from 'react'
import { serializeSceneFile, upsertKey, type SceneFile, type SceneInstance, type Track } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { isTypingTarget } from '../keyboard'

export type GizmoMode = 'translate' | 'rotate' | 'scale'
export type InstanceTransform = SceneInstance['transform']

/** Undo label verb per gizmo mode: `Move hero`, `Rotate hero`, `Scale hero`. */
export const GIZMO_VERB: Record<GizmoMode, string> = { translate: 'Move', rotate: 'Rotate', scale: 'Scale' }
/** Keyboard shortcut per gizmo mode. */
export const GIZMO_KEY: Record<GizmoMode, string> = { translate: 'W', rotate: 'E', scale: 'R' }

// ---------------------------------------------------------------------------------------------
// Paths and ids (pure)
// ---------------------------------------------------------------------------------------------

function normalizeSegments(parts: string[]): string[] {
  const out: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..' && out.length > 0 && out[out.length - 1] !== '..') out.pop()
    else out.push(part)
  }
  return out
}

function dirSegments(filePath: string): string[] {
  return normalizeSegments(filePath.split('/').slice(0, -1))
}

/** Workspace path of a reference relative to the scene file: POSIX `join(dirname(scenePath), rel)`, normalized. */
export function resolveScenePath(scenePath: string, rel: string): string {
  return normalizeSegments([...dirSegments(scenePath), ...rel.split('/')]).join('/')
}

/** `toPath` (a workspace path) relative to the directory of `fromFile`, e.g. `../objects/hero.object.json`. */
export function relativePath(fromFile: string, toPath: string): string {
  const from = dirSegments(fromFile)
  const to = normalizeSegments(toPath.split('/'))
  let common = 0
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++
  return [...from.slice(common).map(() => '..'), ...to.slice(common)].join('/')
}

/** Kebab-case id from a display name ('Hero Shot' -> 'hero-shot'); `fallback` when nothing is left. */
export function toKebabId(name: string, fallback = 'scene'): string {
  const id = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return id || fallback
}

/** `base`, else `base-2`, `base-3`, … whichever is not taken. */
export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  if (!used.has(base)) return base
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`
}

export function withInstance(file: SceneFile, id: string, patch: Partial<SceneInstance>): SceneFile {
  return { ...file, instances: file.instances.map((i) => (i.id === id ? { ...i, ...patch } : i)) }
}

export function withoutInstance(file: SceneFile, id: string): SceneFile {
  return { ...file, instances: file.instances.filter((i) => i.id !== id) }
}

const TRANSFORM_PROPS = ['position', 'rotation', 'scale'] as const

/**
 * Applies a finished gizmo transform. Properties animated by an `instance:<id>.<prop>` track get a
 * key at `time` (the rest transform stays as it was); the others write the rest transform.
 * `keyed` lists the properties that went into keys.
 */
export function applyGizmoTransform(
  base: SceneFile,
  id: string,
  next: InstanceTransform,
  time: number,
): { file: SceneFile; keyed: (typeof TRANSFORM_PROPS)[number][] } {
  const inst = base.instances.find((i) => i.id === id)
  if (!inst) return { file: base, keyed: [] }
  const transform = { ...inst.transform }
  const keyed: (typeof TRANSFORM_PROPS)[number][] = []
  let tracks: Track[] = base.timeline.tracks
  for (const prop of TRANSFORM_PROPS) {
    if (JSON.stringify(next[prop]) === JSON.stringify(inst.transform[prop])) continue
    const target = `instance:${id}.${prop}`
    if (tracks.some((t) => t.target === target)) {
      keyed.push(prop)
      tracks = tracks.map((t) =>
        t.target === target ? upsertKey(t, { t: time, value: next[prop], ease: 'ease-in-out' }) : t,
      )
    } else {
      transform[prop] = next[prop]
    }
  }
  let file = withInstance(base, id, { transform })
  if (keyed.length > 0) file = { ...file, timeline: { ...file.timeline, tracks } }
  return { file, keyed }
}

export function sameScene(a: SceneFile, b: SceneFile): boolean {
  return a === b || serializeSceneFile(a) === serializeSceneFile(b)
}

// ---------------------------------------------------------------------------------------------
// The hook
// ---------------------------------------------------------------------------------------------

export interface SceneTabOptions {
  /** The active tab's path when it is a scene tab, else null. */
  path: string | null
  /** Its committed file (what is on disk, as far as the app knows); null until loaded or on error. */
  file: SceneFile | null
  /** Its Stage, once created. */
  stage: Stage | null
  /** Counter the app bumps on every `scene-changed` event for `path`. */
  externalChange: number
  /** Saves a new version of the file and records it in the undo history. */
  commit(path: string, next: SceneFile, label: string): void
  /**
   * A gesture ended after the file changed on disk: re-read it (disk wins). `pending` is the
   * gesture's result, which the app still saves when the change was the echo of its own last save.
   */
  reload(path: string, pending: SceneFile | null, label: string): void
  /** A gizmo gesture started or ended, so the app holds back re-fetches meanwhile. */
  onGestureChange(path: string, active: boolean): void
  /** Keyboard shortcuts (W/E/R, Escape, Delete) are off while false (e.g. a dialog is open). */
  keyboard?: boolean
}

export interface SceneTabApi {
  /** The file to show: the committed file with a gesture in progress applied. */
  file: SceneFile | null
  selected: string | null
  select(id: string | null): void
  gizmoMode: GizmoMode
  setGizmoMode(mode: GizmoMode): void
  /** Live edit (a drawer section mid-gesture): shown and sent to the Stage, not saved. */
  change(next: SceneFile): void
  /** Saves an edit (drawer sections, timeline). */
  commit(next: SceneFile, label: string): void
  /** A drawer gesture ended after an outside change: re-read the file (disk wins). */
  reload(): void
  /** Adds an instance of `objectPath` (workspace path) with id `baseId`, deduplicated with -2, -3, … */
  addInstance(objectPath: string, baseId: string): void
  removeInstance(id: string): void
}

interface Live {
  path: string
  /** the committed file the live edit started from; a new committed file drops the live edit */
  base: SceneFile
  file: SceneFile
}

interface GizmoGesture {
  path: string
  instanceId: string
  verb: string
  base: SceneFile
  current: SceneFile
  externalAtStart: number
}

/**
 * State and editing for the active scene tab: selection (per tab), gizmo mode, gizmo write-back and
 * instance add/remove. A gizmo drag is one gesture: `start` holds back re-fetches, `change` updates
 * the shown file live, `end` commits once (`Move <id>` / `Rotate <id>` / `Scale <id>`), or re-reads
 * the file instead when it changed on disk meanwhile.
 */
export function useSceneTab(opts: SceneTabOptions): SceneTabApi {
  const latest = useRef(opts)
  latest.current = opts
  const { path, file, stage } = opts

  const [selection, setSelection] = useState<Record<string, string | null>>({})
  const [gizmoMode, setMode] = useState<GizmoMode>('translate')
  const [live, setLiveState] = useState<Live | null>(null)
  const liveRef = useRef<Live | null>(null)
  const gesture = useRef<GizmoGesture | null>(null)
  const modeRef = useRef(gizmoMode)
  modeRef.current = gizmoMode

  const setLive = useCallback((next: Live | null) => {
    liveRef.current = next
    setLiveState(next)
  }, [])

  const selectedRaw = path ? (selection[path] ?? null) : null
  const selected = selectedRaw !== null && file?.instances.some((i) => i.id === selectedRaw) ? selectedRaw : null
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  const shownLive = live && live.path === path && live.base === file ? live.file : null
  const shown = shownLive ?? file

  const select = useCallback((id: string | null) => {
    const p = latest.current.path
    if (!p) return
    setSelection((s) => (s[p] === id ? s : { ...s, [p]: id }))
    latest.current.stage?.select(id)
  }, [])

  const setGizmoMode = useCallback((mode: GizmoMode) => {
    setMode(mode)
    latest.current.stage?.setGizmoMode(mode)
  }, [])

  // A new Stage (tab opened, switched, or recreated) gets the tab's selection and the gizmo mode.
  useEffect(() => {
    if (!stage) return
    stage.setGizmoMode(modeRef.current)
    stage.select(selectedRef.current)
  }, [stage])

  // The selected instance went away (removed here or on disk): clear the Stage's selection too.
  useEffect(() => {
    if (stage && selectedRaw !== null && selected === null && file) stage.select(null)
  }, [stage, selectedRaw, selected, file])

  const commit = useCallback(
    (next: SceneFile, label: string) => {
      const { path: p, file: f } = latest.current
      if (!p || !f) return
      setLive(null)
      if (!sameScene(next, f)) latest.current.commit(p, next, label)
    },
    [setLive],
  )

  // Stage events: pick → selection, gizmo → one gesture per drag.
  useEffect(() => {
    if (!stage) return
    const offPick = stage.onPick((id) => {
      const p = latest.current.path
      if (!p) return
      setSelection((s) => ({ ...s, [p]: id }))
      stage.select(id)
    })
    const offGizmo = stage.onGizmo((e) => {
      const o = latest.current
      if (!o.path || !o.file) return
      if (e.phase === 'start') {
        gesture.current = {
          path: o.path,
          instanceId: e.instanceId,
          verb: GIZMO_VERB[modeRef.current],
          base: o.file,
          current: o.file,
          externalAtStart: o.externalChange,
        }
        o.onGestureChange(o.path, true)
        return
      }
      const g = gesture.current
      if (!g || g.path !== o.path || g.instanceId !== e.instanceId) return
      if (e.phase === 'change') {
        g.current = withInstance(g.base, e.instanceId, { transform: e.transform })
        setLive({ path: g.path, base: g.base, file: g.current })
        return
      }
      const { file: finalFile, keyed } = applyGizmoTransform(g.base, e.instanceId, e.transform, stage.time ?? 0)
      g.current = finalFile
      gesture.current = null
      setLive(null)
      o.onGestureChange(g.path, false)
      const label = keyed.length > 0 ? `Key ${keyed.join('/')} ${g.instanceId}` : `${g.verb} ${g.instanceId}`
      if (o.externalChange !== g.externalAtStart) o.reload(g.path, g.current, label)
      else if (!sameScene(g.current, g.base)) o.commit(g.path, g.current, label)
    })
    return () => {
      offPick()
      offGizmo()
      const g = gesture.current
      if (g) {
        // Stage gone mid-drag (tab closed or switched): drop the gesture but release the hold.
        gesture.current = null
        latest.current.onGestureChange(g.path, false)
      }
    }
  }, [stage, setLive])

  const change = useCallback(
    (next: SceneFile) => {
      const { path: p, file: f, stage: s } = latest.current
      if (!p || !f) return
      setLive({ path: p, base: f, file: next })
      s?.updateScene(next)
    },
    [setLive],
  )

  const reload = useCallback(() => {
    const p = latest.current.path
    if (!p) return
    const pending = liveRef.current?.path === p ? liveRef.current.file : null
    setLive(null)
    latest.current.reload(p, pending, 'Edit')
  }, [setLive])

  const addInstance = useCallback(
    (objectPath: string, baseId: string) => {
      const { path: p, file: f } = latest.current
      if (!p || !f) return
      const id = uniqueId(toKebabId(baseId, 'instance'), f.instances.map((i) => i.id))
      const instance: SceneInstance = {
        id,
        object: relativePath(p, objectPath),
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        visible: true,
      }
      commit({ ...f, instances: [...f.instances, instance] }, `Add ${id}`)
      select(id)
    },
    [commit, select],
  )

  const removeInstance = useCallback(
    (id: string) => {
      const f = latest.current.file
      if (!f || !f.instances.some((i) => i.id === id)) return
      commit(withoutInstance(f, id), `Remove ${id}`)
      if (selectedRef.current === id) select(null)
    },
    [commit, select],
  )

  // W / E / R switch the gizmo, Escape deselects, Delete / Backspace remove the selection.
  const active = path !== null && opts.keyboard !== false
  useEffect(() => {
    if (!active) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()
      const mode = (Object.keys(GIZMO_KEY) as GizmoMode[]).find((m) => GIZMO_KEY[m].toLowerCase() === key)
      if (mode) {
        e.preventDefault()
        setGizmoMode(mode)
      } else if (e.key === 'Escape' && selectedRef.current !== null) {
        e.preventDefault()
        select(null)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current !== null) {
        e.preventDefault()
        removeInstance(selectedRef.current)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [active, removeInstance, select, setGizmoMode])

  return {
    file: shown,
    selected,
    select,
    gizmoMode,
    setGizmoMode,
    change,
    commit,
    reload,
    addInstance,
    removeInstance,
  }
}
