import type { ReactNode } from 'react'
import { PanelSection, ScrollFade } from '../ui'

/** One block of the Inspector. Later phases append their own (Task 6.4 regroups them by intent). */
export interface InspectorSection {
  id: string
  title: string
  render(): ReactNode
}

export interface InspectorProps {
  /** The active asset's name and kind ("Object", "Scene", "Character"); omitted on Home. */
  title?: string
  subtitle?: string
  sections: InspectorSection[]
  /** Shown when `sections` is empty. */
  emptyMessage?: string
  /** Notices pinned above the sections (undo skipped, save errors). */
  notices?: ReactNode
}

/** Right column: the active asset's header and its parameter sections (collapsible, remembered per section). */
export function Inspector({ title, subtitle, sections, emptyMessage = 'Select an object to see its properties.', notices }: InspectorProps) {
  return (
    <section aria-label="Inspector" className="flex h-full min-h-0 flex-col bg-chrome text-body text-fg">
      <header className="flex h-11 shrink-0 items-center gap-2 px-4">
        <h2 data-testid="inspector-title" className="m-0 min-w-0 flex-1 truncate text-body font-semibold">
          {title ?? 'Inspector'}
        </h2>
        {subtitle && <span className="shrink-0 text-label text-fg-subtle">{subtitle}</span>}
      </header>
      {notices}
      {sections.length === 0 ? (
        <p className="m-auto max-w-56 px-4 text-center text-body text-fg-muted">{emptyMessage}</p>
      ) : (
        <ScrollFade className="min-h-0 flex-1 border-t border-line">
          {sections.map((section) => (
            <div key={section.id} data-section={section.id} className="border-b border-line text-label last:border-b-0">
              <PanelSection title={section.title} storageKey={`inspector.${section.id}`}>
                <div className="flex flex-col">{section.render()}</div>
              </PanelSection>
            </div>
          ))}
        </ScrollFade>
      )}
    </section>
  )
}
