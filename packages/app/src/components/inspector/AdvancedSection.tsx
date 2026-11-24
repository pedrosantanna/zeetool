import type { ReactNode } from 'react'
import { Disclosure } from '../../ui'

export interface AdvancedGroup {
  id: string
  title: string
  content: ReactNode
}

/**
 * "Advanced" at the bottom of an inspector tab: collapsed by default (remembered per tab), it holds the
 * technical sections one level down, each under a small heading.
 */
export function AdvancedSection({ id, groups }: { id: string; groups: readonly AdvancedGroup[] }) {
  const visible = groups.filter((g) => g.content != null && g.content !== false)
  if (visible.length === 0) return null
  return (
    <div className="border-b border-line px-4 py-2 last:border-b-0" data-section={`${id}-advanced`}>
      <Disclosure label="Advanced" summary={visible.map((g) => g.title).join(', ')} storageKey={`inspector.${id}.advanced`} testId={`${id}-advanced`}>
        {visible.map((g) => (
          <section key={g.id} data-section={g.id} aria-label={g.title} className="flex flex-col gap-2 border-t border-line pt-3 pb-2 text-label first:border-t-0 first:pt-1">
            <h3 className="m-0 text-label font-semibold text-fg">{g.title}</h3>
            <div className="flex flex-col">{g.content}</div>
          </section>
        ))}
      </Disclosure>
    </div>
  )
}
