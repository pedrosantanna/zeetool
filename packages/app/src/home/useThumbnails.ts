import { useEffect, useState } from 'react'
import type { ObjectIndexEntry, SceneIndexEntry, WorkspaceEvent } from '@zee-tool/engine'
import type { Connection } from '../components/Library'
import { subscribe } from '../workspace/client'
import { ThumbnailQueue, type ThumbState, type ThumbnailDeps } from './ThumbnailCache'
import { OffscreenThumbnailer, createThumbnailDeps } from './thumbRender'

export interface Thumbnails {
  /** Per workspace path: the thumbnail's state (url once rendered or read from the cache). */
  thumbs: Record<string, ThumbState>
  /** Per path: time of the last change event this session (Home's "Last change" sort). */
  lastEvent: Record<string, number>
}

export interface UseThumbnailsOptions {
  connection: Connection
  entries: ObjectIndexEntry[]
  scenes: SceneIndexEntry[]
  /** Test seam: thumbnail I/O. Default: one offscreen Stage plus the workspace client. */
  deps?: ThumbnailDeps
  /** False skips everything (a parent already owns the queue). */
  enabled?: boolean
}

/**
 * ONE thumbnail queue (and one hidden Stage) for the app: Home and the Library share it. Every valid
 * file gets a thumbnail; a change event re-renders the file's (an object change also refreshes every
 * scene that may use it).
 */
export function useThumbnails({ connection, entries, scenes, deps, enabled = true }: UseThumbnailsOptions): Thumbnails {
  const [thumbs, setThumbs] = useState<Record<string, ThumbState>>({})
  const [lastEvent, setLastEvent] = useState<Record<string, number>>({})
  const [queue, setQueue] = useState<ThumbnailQueue | null>(null)

  useEffect(() => {
    if (!enabled) return
    const thumbnailer = deps ? null : new OffscreenThumbnailer()
    const q = new ThumbnailQueue(deps ?? createThumbnailDeps(thumbnailer!), (path, state) =>
      setThumbs((m) => ({ ...m, [path]: state })),
    )
    setQueue(q)
    return () => {
      q.cancel()
      thumbnailer?.dispose()
      setQueue(null)
    }
  }, [deps, enabled])

  useEffect(() => {
    if (!queue || connection !== 'connected') return
    for (const e of [...scenes, ...entries]) if (e.error === null && !thumbs[e.path]) queue.request(e.path)
  }, [queue, connection, entries, scenes, thumbs])

  useEffect(() => {
    if (!queue) return
    return subscribe((event: WorkspaceEvent) => {
      if (event.type !== 'object-changed' && event.type !== 'scene-changed') return
      const now = Date.now()
      setLastEvent((m) => ({ ...m, [event.path]: now }))
      queue.request(event.path)
      if (event.type === 'object-changed') for (const s of scenes) if (s.error === null) queue.request(s.path)
    })
  }, [queue, scenes])

  return { thumbs, lastEvent }
}
