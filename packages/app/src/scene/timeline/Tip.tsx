import type { ReactElement, ReactNode } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'

/** Hover/focus tooltip in the app's style; `children` is the trigger element (a button). */
export function Tip({ label, kbd, children, side = 'top' }: { label: ReactNode; kbd?: string; children: ReactElement; side?: 'top' | 'bottom' }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={6} className="z-[70]">
          <Tooltip.Popup className="flex items-center gap-2 rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border">
            {label}
            {kbd && <kbd className="font-mono text-muted">{kbd}</kbd>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** Icon button look shared by the timeline toolbar (hover, focus, active, pressed and disabled states). */
export const ICON_BUTTON =
  'grid size-6 shrink-0 place-items-center rounded-sm text-muted outline-none select-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-accent/20 aria-pressed:text-accent aria-pressed:hover:bg-accent/30'

/** Small text button (Key buttons, popover actions). */
export const TEXT_BUTTON =
  'flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-1.5 text-foreground outline-none select-none hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:pointer-events-none disabled:opacity-40'
