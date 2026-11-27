import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { createZeeSession, type SessionSnapshot, type ZeeSession } from './session'

const SessionContext = createContext<ZeeSession | null>(null)

/** One session per app, alive as long as the page (no dispose on unmount: StrictMode re-runs effects). Pass `session` to share one. */
export function SessionProvider({ session, children }: { session?: ZeeSession; children: ReactNode }) {
  const own = useMemo(() => session ?? createZeeSession(), [session])
  return <SessionContext.Provider value={own}>{children}</SessionContext.Provider>
}

export function useSession(): ZeeSession {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}

export function useSessionSnapshot(): SessionSnapshot {
  const s = useSession()
  return useSyncExternalStore(s.subscribe, s.getSnapshot, s.getSnapshot)
}
