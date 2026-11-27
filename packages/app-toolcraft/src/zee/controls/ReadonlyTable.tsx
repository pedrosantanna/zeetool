import * as React from 'react'

/** Label and value pairs, read only. */
export function ReadonlyTable({ rows, testId }: { rows: readonly { label: string; value: React.ReactNode; mono?: boolean }[]; testId?: string }): React.JSX.Element {
  return (
    <dl className="m-0 grid min-w-0 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs" data-testid={testId}>
      {rows.map((r) => (
        <React.Fragment key={r.label}>
          <dt className="text-[color:color-mix(in_oklab,var(--foreground)_55%,transparent)]">{r.label}</dt>
          <dd className={`m-0 min-w-0 truncate text-right ${r.mono ? 'font-mono tabular-nums' : ''}`} data-mono={r.mono ? '' : undefined}>
            {r.value}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}
