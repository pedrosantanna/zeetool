import * as React from 'react'
import { Button } from '@/toolcraft/ui'

export interface ActionSpec {
  id: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
  busy?: boolean
  testId?: string
  tone?: 'default' | 'primary' | 'danger'
}

const VARIANT = { default: 'secondary', primary: 'default', danger: 'destructive' } as const

/** A row of buttons; a busy action shows a spinner and blocks input. */
export function ActionRow({ actions, onAction }: { actions: readonly ActionSpec[]; onAction(id: string): void }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-zee-action-row="" role="group">
      {actions.map((a) => (
        <Button
          className="min-w-0 flex-1"
          data-testid={a.testId}
          data-tone={a.tone ?? 'default'}
          disabled={a.disabled || a.busy}
          loading={a.busy}
          key={a.id}
          onClick={() => onAction(a.id)}
          size="sm"
          type="button"
          variant={VARIANT[a.tone ?? 'default']}
        >
          {a.icon}
          <span className="truncate">{a.label}</span>
        </Button>
      ))}
    </div>
  )
}
