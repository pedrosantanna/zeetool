import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react'

export type Theme = 'dark' | 'light'

/** Joins class names, skipping falsy values. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

const PortalContext = createContext<HTMLElement | null>(null)

/**
 * Where popups (menus, popovers, tooltips, toasts) render. Inside a `ThemeScope` it is the scope's
 * own portal layer, so a light subtree gets light popups; elsewhere it is `document.body`.
 */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContext) ?? undefined
}

export interface ThemeScopeProps {
  theme: Theme
  children: ReactNode
  className?: string
  style?: CSSProperties
}

/**
 * A subtree with its own theme (`data-theme`), plus a portal layer for that subtree's popups.
 * The app root sets the theme on <html>; this is for previews such as the UI gallery.
 */
export function ThemeScope({ theme, children, className, style }: ThemeScopeProps) {
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  return (
    <div data-theme={theme} className={className} style={style}>
      <PortalContext.Provider value={layer}>{children}</PortalContext.Provider>
      <div ref={setLayer} data-theme={theme} className="contents font-sans text-body text-fg" />
    </div>
  )
}
