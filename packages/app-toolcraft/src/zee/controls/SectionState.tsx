import * as React from 'react'
import { WarningCircleIcon } from '@phosphor-icons/react'
import { Spinner } from '@/toolcraft/ui'

/** A section body that has nothing to show yet: empty, loading or error. */
export function SectionState({ state, message, testId }: { state: 'empty' | 'loading' | 'error'; message: string; testId?: string }): React.JSX.Element {
  return (
    <div
      aria-live={state === 'error' ? 'assertive' : 'polite'}
      className={`flex min-h-9 items-center gap-2 px-1 py-2 text-xs ${state === 'error' ? 'text-[color:var(--destructive,#dc2626)]' : 'text-[color:color-mix(in_oklab,var(--foreground)_55%,transparent)]'}`}
      data-state={state}
      data-testid={testId}
      role={state === 'error' ? 'alert' : 'status'}
    >
      {state === 'loading' ? <Spinner aria-hidden /> : null}
      {state === 'error' ? <WarningCircleIcon aria-hidden className="size-3.5 shrink-0" /> : null}
      <span className="min-w-0 truncate">{message}</span>
    </div>
  )
}
