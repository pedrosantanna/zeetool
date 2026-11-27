import * as React from 'react'
import { DotsThreeIcon } from '@phosphor-icons/react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/toolcraft/ui'

export const FIELD_LABEL_CLASS = 'w-14 shrink-0 truncate text-xs text-[color:color-mix(in_oklab,var(--foreground)_60%,transparent)]'

export interface FieldRowProps {
  label: string
  htmlFor?: string
  status?: { tone: 'override'; label: string }
  actions?: readonly { id: string; label: string }[]
  onAction?(id: string): void
  disabled?: boolean
  children: React.ReactNode
}

/** The label row custom controls do not get from the runtime: label, optional status dot and field actions, value slot. */
export function FieldRow({ label, htmlFor, status, actions, onAction, disabled, children }: FieldRowProps): React.JSX.Element {
  return (
    <div
      className="group/field-row relative flex w-full min-w-0 items-center gap-1"
      data-disabled={disabled ? '' : undefined}
      data-zee-field-row={label}
    >
      {status ? (
        <span
          aria-label={status.label}
          className="absolute top-1/2 -left-2.5 size-1.5 -translate-y-1/2 rounded-full bg-[color:var(--primary,currentColor)]"
          data-zee-field-status={status.tone}
          role="img"
          title={status.label}
        />
      ) : null}
      <label className={FIELD_LABEL_CLASS} htmlFor={htmlFor}>
        {label}
      </label>
      <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
      {actions && actions.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`Actions for ${label}`}
                className="opacity-0 group-hover/field-row:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100"
                data-zee-field-actions=""
                disabled={disabled}
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <DotsThreeIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {actions.map((a) => (
              <DropdownMenuItem key={a.id} onClick={() => onAction?.(a.id)}>
                {a.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}
