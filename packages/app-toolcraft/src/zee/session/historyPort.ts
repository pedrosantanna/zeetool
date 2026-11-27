import type { ToolcraftHistoryPort } from '@/toolcraft/runtime/composition/history-port'
import type { ZeeSession } from './session'

type PortSnapshot = ReturnType<ToolcraftHistoryPort['getSnapshot']>

/**
 * The session's file-text history as the runtime's port. A skipped step sets the session notice
 * (`Undo skipped: <name> changed outside Zee Tool`); that happens in `session.undo`/`redo`.
 */
export function toolcraftHistoryPort(session: ZeeSession): ToolcraftHistoryPort {
  const { history } = session
  let cached: { version: number; value: PortSnapshot } | null = null
  return {
    getSnapshot() {
      const version = history.getVersion()
      if (!cached || cached.version !== version) {
        const value: PortSnapshot = { available: true, canUndo: history.canUndo, canRedo: history.canRedo }
        // Keep the identity when nothing the runtime reads changed (useSyncExternalStore).
        cached =
          cached && cached.value.canUndo === value.canUndo && cached.value.canRedo === value.canRedo
            ? { version, value: cached.value }
            : { version, value }
      }
      return cached.value
    },
    subscribe: (changed) => history.subscribe(changed),
    undo: () => session.undo(),
    redo: () => session.redo(),
  }
}
