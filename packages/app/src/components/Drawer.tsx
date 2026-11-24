import { Fragment, type ReactNode } from 'react'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { Separator } from '@base-ui/react/separator'

/** One Figma-style section of the right drawer. Later phases append their own. */
export interface DrawerSection {
  id: string
  title: string
  render(): ReactNode
}

export interface DrawerProps {
  sections: DrawerSection[]
  /** shown when `sections` is empty */
  emptyMessage?: string
  /** optional strip pinned above the sections (undo/redo) */
  header?: ReactNode
}

export const DRAWER_WIDTH = 320

export function Drawer({ sections, emptyMessage = 'Select an object to see its properties.', header }: DrawerProps) {
  return (
    <aside
      aria-label="Properties"
      style={{ width: DRAWER_WIDTH }}
      className="flex h-full shrink-0 flex-col border-l border-border bg-panel"
    >
      {header}
      {sections.length === 0 ? (
        <p className="m-auto max-w-56 px-4 text-center text-muted">{emptyMessage}</p>
      ) : (
        <ScrollArea.Root className="relative min-h-0 flex-1">
          <ScrollArea.Viewport className="h-full outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
            {sections.map((section, i) => (
              <Fragment key={section.id}>
                {i > 0 && <Separator className="h-px bg-border" />}
                <section aria-labelledby={`drawer-${section.id}`} data-section={section.id} className="px-3 pt-2.5 pb-3">
                  <h2 id={`drawer-${section.id}`} className="mb-2 text-[11px] font-semibold text-foreground">
                    {section.title}
                  </h2>
                  {section.render()}
                </section>
              </Fragment>
            ))}
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar className="flex w-1.5 justify-center p-px opacity-0 transition-opacity data-[hovering]:opacity-100 data-[scrolling]:opacity-100">
            <ScrollArea.Thumb className="w-full rounded-full bg-muted/50" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      )}
    </aside>
  )
}
