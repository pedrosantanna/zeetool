import type { ReactElement, ReactNode } from 'react'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import { IconCheck } from './icons'
import { Kbd } from './Kbd'
import { ITEM_CLASS, POPUP_CLASS } from './popup'
import { cx, usePortalContainer } from './theme'

export type MenuEntry =
  | {
      label: string
      icon?: ReactNode
      shortcut?: string | string[]
      onSelect?(): void
      disabled?: boolean
      danger?: boolean
      /** Makes the item a checkbox item (View menu: Grid, Perspective). */
      checked?: boolean
      testId?: string
    }
  | { separator: true }
  | { heading: string }

export interface MenuProps {
  /** The trigger button (a Button or IconButton). */
  trigger: ReactElement
  items: readonly MenuEntry[]
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
}

/** Dropdown menu (Base UI Menu): arrow keys, type-ahead, Escape, focus return built in. */
export function Menu({ trigger, items, side = 'bottom', align = 'start' }: MenuProps) {
  const container = usePortalContainer()
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal container={container}>
        <BaseMenu.Positioner side={side} align={align} sideOffset={6} className="z-50 outline-none">
          <BaseMenu.Popup className={cx(POPUP_CLASS, 'min-w-52 p-1')}>
            {items.map((item, i) => {
              if ('separator' in item) return <BaseMenu.Separator key={i} className="mx-1 my-1 h-px bg-line" />
              if ('heading' in item)
                return (
                  <div key={i} className="px-2 pt-1.5 pb-1 text-caption font-medium text-fg-subtle">
                    {item.heading}
                  </div>
                )
              const body = (
                <>
                  {item.checked !== undefined ? (
                    <span className="flex size-4 items-center justify-center">{item.checked && <IconCheck size={14} />}</span>
                  ) : (
                    item.icon
                  )}
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.shortcut && <Kbd keys={item.shortcut} className="ml-4" />}
                </>
              )
              const cls = cx(ITEM_CLASS, item.danger && 'text-danger [&>svg]:text-danger data-highlighted:bg-danger-soft')
              return item.checked !== undefined ? (
                <BaseMenu.CheckboxItem key={i} data-testid={item.testId} checked={item.checked} onCheckedChange={() => item.onSelect?.()} disabled={item.disabled} className={cls}>
                  {body}
                </BaseMenu.CheckboxItem>
              ) : (
                <BaseMenu.Item key={i} data-testid={item.testId} onClick={() => item.onSelect?.()} disabled={item.disabled} className={cls}>
                  {body}
                </BaseMenu.Item>
              )
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}
