/**
 * Shared look of popups (menus, selects, popovers): a white card with a hairline and soft shadow. Opens and
 * closes with a short scale + fade from its anchor (`zee-popup-motion`, Base UI's starting/ending styles).
 */
export const POPUP_CLASS =
  'origin-(--transform-origin) rounded-control border border-line bg-card text-body text-fg shadow-popover outline-none zee-popup-motion data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0'

/** One row in a menu or select list. */
export const ITEM_CLASS =
  'flex h-8 cursor-default items-center gap-2 rounded-inner px-2 text-body outline-none select-none data-disabled:opacity-45 data-highlighted:bg-field [&>svg]:shrink-0 [&>svg]:text-fg-muted'

/** Motion for popups that keep their own look (the Render dialog's older selects and tooltips). */
export const POPUP_MOTION_CLASS =
  'origin-(--transform-origin) zee-popup-motion data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0'

/** Modal dialogs: the backdrop fades; the dialog scales up from 0.97 and fades in, a little faster out. */
export const DIALOG_BACKDROP_MOTION_CLASS =
  'transition-opacity duration-(--zee-motion-dialog) ease-(--zee-ease-enter) data-ending-style:opacity-0 data-ending-style:duration-(--zee-motion-dialog-exit) data-starting-style:opacity-0'
export const DIALOG_MOTION_CLASS =
  'transition-[opacity,scale] duration-(--zee-motion-dialog) ease-(--zee-ease-enter) data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-(--zee-motion-dialog-exit) data-ending-style:ease-(--zee-ease-exit) data-starting-style:scale-[0.97] data-starting-style:opacity-0'
