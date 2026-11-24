import type { ReactElement, ReactNode } from 'react'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { Kbd } from './Kbd'
import { usePortalContainer } from './theme'

export interface TooltipProps {
  /** The trigger: one element that accepts a ref and DOM props (a button). */
  children: ReactElement
  content: ReactNode
  /** Shortcut caps shown after the text, e.g. `['⌘', 'Z']`. */
  shortcut?: string | string[]
  side?: 'top' | 'bottom' | 'left' | 'right'
  /** Hover delay in ms (default 500; a `TooltipProvider` groups delays). */
  delay?: number
}

/** Groups tooltip delays: once one is open, neighbours open instantly. Wrap the app once. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <BaseTooltip.Provider delay={500} closeDelay={0}>
      {children}
    </BaseTooltip.Provider>
  )
}

/** A short label (and shortcut) on hover or keyboard focus. Not for essential information. */
export function Tooltip({ children, content, shortcut, side = 'bottom', delay }: TooltipProps) {
  const container = usePortalContainer()
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} delay={delay} />
      <BaseTooltip.Portal container={container}>
        <BaseTooltip.Positioner side={side} sideOffset={6} className="z-50">
          <BaseTooltip.Popup className="flex origin-(--transform-origin) items-center gap-2 rounded-inner bg-primary px-2 py-1 text-label font-medium text-primary-fg shadow-popover transition-[opacity,scale] duration-(--zee-motion-tooltip) ease-(--zee-ease-enter) data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-95 data-starting-style:opacity-0">
            {content}
            {shortcut && <Kbd keys={shortcut} className="-mr-1 [&>kbd]:border-transparent [&>kbd]:bg-primary-fg/15 [&>kbd]:text-primary-fg/80 [&>kbd]:shadow-none" />}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}
