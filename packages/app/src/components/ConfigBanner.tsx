import { useEffect, useState } from 'react'

/** Dismissible banner for `zee.config.ts` load errors and problems. A different message list shows it again. */
export function ConfigBanner({ messages }: { messages: string[] }) {
  const key = messages.join('\n')
  const [dismissed, setDismissed] = useState<string | null>(null)
  useEffect(() => {
    if (key === '') setDismissed(null)
  }, [key])
  if (messages.length === 0 || dismissed === key) return null
  return (
    <div
      role="alert"
      data-testid="config-banner"
      className="col-span-full flex items-start justify-between gap-3 border-b border-border bg-panel-raised px-3 py-1.5 text-[11px] text-danger"
    >
      <ul className="flex min-w-0 flex-col gap-0.5">
        {messages.map((m, i) => (
          <li key={i} className="break-words">
            {m}
          </li>
        ))}
      </ul>
      <button
        type="button"
        data-testid="config-banner-dismiss"
        aria-label="Dismiss"
        onClick={() => setDismissed(key)}
        className="shrink-0 rounded-sm px-1 text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent"
      >
        ✕
      </button>
    </div>
  )
}
