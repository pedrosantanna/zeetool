import type { KeyboardEvent } from 'react'

/**
 * Radio-group keyboard model shared by Segmented, ChipGroup, SwatchRow and CardGrid: arrows move
 * focus *and* select (WAI-ARIA radio group), wrapping at the ends; Home/End jump to the ends. In a
 * grid (`columns` > 1) Up/Down move by a row and stay put at the top/bottom edge.
 *
 * Items are the group's `[role="radio"]` descendants that are not `aria-disabled`; selecting means
 * clicking the item, so the item's own `onClick` stays the single selection path.
 */
export function onRadioGroupKeyDown(e: KeyboardEvent<HTMLElement>, opts: { grid?: boolean } = {}) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')).filter(
    (el) => el.getAttribute('aria-disabled') !== 'true' && !(el as HTMLButtonElement).disabled,
  )
  if (items.length === 0) return
  const current = items.indexOf(document.activeElement as HTMLElement)
  const from = current === -1 ? 0 : current
  const columns = opts.grid ? gridColumns(items) : 1
  let next: number | null = null
  switch (e.key) {
    case 'ArrowRight':
      next = (from + 1) % items.length
      break
    case 'ArrowLeft':
      next = (from - 1 + items.length) % items.length
      break
    case 'ArrowDown':
      next = opts.grid ? (from + columns < items.length ? from + columns : from) : (from + 1) % items.length
      break
    case 'ArrowUp':
      next = opts.grid ? (from - columns >= 0 ? from - columns : from) : (from - 1 + items.length) % items.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = items.length - 1
      break
    default:
      return
  }
  e.preventDefault()
  const target = items[next]!
  target.focus()
  if (next !== current) target.click()
}

/** Items sharing the first item's row (by layout); 1 when layout is unknown (jsdom). */
function gridColumns(items: HTMLElement[]): number {
  const top = items[0]!.getBoundingClientRect().top
  const n = items.filter((el) => el.getBoundingClientRect().top === top).length
  return n === items.length && top === 0 && items[0]!.getBoundingClientRect().height === 0 ? 1 : Math.max(1, n)
}

/** Roving tabindex: the selected option (or the first enabled one) is the group's single tab stop. */
export function tabStopOf<T>(options: readonly { value: T; disabled?: boolean }[], value: T | null | undefined): T | undefined {
  const selected = options.find((o) => o.value === value && !o.disabled)
  return (selected ?? options.find((o) => !o.disabled))?.value
}
