import { useState, type ReactNode } from 'react'
import { ScrollFade, Tabs } from '../ui'
import { readPref, writePref } from '../ui/storage'

export type InspectorTab = 'model' | 'visual' | 'export'

const TABS: { value: InspectorTab; label: string }[] = [
  { value: 'model', label: 'Model' },
  { value: 'visual', label: 'Visual' },
  { value: 'export', label: 'Export' },
]

const TAB_KEY = 'zee.ui.inspector.tab'

export interface InspectorProps {
  /** The active asset's name and kind ("Object", "Scene", "Character"); omitted on Home. */
  title?: string
  subtitle?: string
  /** Content per tab, by intent; null shows `emptyMessage` instead of tabs. */
  tabs: Record<InspectorTab, ReactNode> | null
  /** Shown when there are no tabs. */
  emptyMessage?: string
  /** Notices pinned above the tabs (undo skipped, save errors). */
  notices?: ReactNode
}

function readTab(): InspectorTab {
  const v = readPref<unknown>(TAB_KEY, 'model')
  return v === 'visual' || v === 'export' ? v : 'model'
}

/**
 * Right column: the active asset's header and three tabs by intent — Model (what it is and how it
 * moves), Visual (how it looks), Export (files out). The chosen tab is a UI preference (localStorage).
 */
export function Inspector({ title, subtitle, tabs, emptyMessage = 'Select an object to see its properties.', notices }: InspectorProps) {
  const [tab, setTabState] = useState<InspectorTab>(readTab)
  /** The content fades in on a tab switch, never on first paint or when the asset changes. */
  const [switched, setSwitched] = useState(false)
  const setTab = (t: InspectorTab) => {
    setTabState(t)
    setSwitched(true)
    writePref(TAB_KEY, t)
  }
  return (
    <section aria-label="Inspector" className="flex h-full min-h-0 flex-col bg-chrome text-body text-fg">
      <header className="flex h-11 shrink-0 items-center gap-2 px-4">
        <h2 data-testid="inspector-title" className="m-0 min-w-0 flex-1 truncate text-body font-semibold">
          {title ?? 'Inspector'}
        </h2>
        {subtitle && <span className="shrink-0 text-label text-fg-subtle">{subtitle}</span>}
      </header>
      {notices}
      {tabs === null ? (
        <p className="m-auto max-w-56 px-4 text-center text-body text-fg-muted">{emptyMessage}</p>
      ) : (
        <>
          <Tabs label="Inspector" value={tab} onChange={setTab} tabs={TABS} className="shrink-0" />
          <ScrollFade className="min-h-0 flex-1">
            <div
              key={tab}
              role="tabpanel"
              aria-label={TABS.find((t) => t.value === tab)!.label}
              data-testid={`inspector-panel-${tab}`}
              data-tab={tab}
              className={switched ? 'zee-tab-in' : undefined}
            >
              {tabs[tab]}
            </div>
          </ScrollFade>
        </>
      )}
    </section>
  )
}
