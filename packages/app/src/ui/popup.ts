/** Shared look of popups (menus, selects, popovers): a white card with a hairline and soft shadow. */
export const POPUP_CLASS =
  'origin-(--transform-origin) rounded-control border border-line bg-card text-body text-fg shadow-popover outline-none transition-[opacity,scale] duration-120 ease-zee data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0'

/** One row in a menu or select list. */
export const ITEM_CLASS =
  'flex h-8 cursor-default items-center gap-2 rounded-inner px-2 text-body outline-none select-none data-disabled:opacity-45 data-highlighted:bg-field [&>svg]:shrink-0 [&>svg]:text-fg-muted'
