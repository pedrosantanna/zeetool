import type { ReactNode } from 'react'
import { Toast as BaseToast } from '@base-ui/react/toast'
import { IconCheck, IconClose, IconWarning } from './icons'
import { cx, usePortalContainer } from './theme'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

/**
 * Toast host. Wrap the app once; call `useToast().add({ title, description?, type? })` anywhere.
 * Toasts stack at the bottom centre, pause on hover, and are announced politely (errors assertively).
 */
export function ToastProvider({ children, timeout = 5000 }: { children: ReactNode; timeout?: number }) {
  return (
    <BaseToast.Provider timeout={timeout} limit={3}>
      {children}
      <ToastViewport />
    </BaseToast.Provider>
  )
}

export const useToast = BaseToast.useToastManager

const ICON: Record<ToastType, ReactNode> = {
  info: null,
  success: <IconCheck size={16} className="text-success" />,
  warning: <IconWarning size={16} className="text-warning" />,
  error: <IconWarning size={16} className="text-danger" />,
}

function ToastViewport() {
  const container = usePortalContainer()
  const { toasts } = BaseToast.useToastManager()
  return (
    <BaseToast.Portal container={container}>
      <BaseToast.Viewport className="fixed bottom-20 left-1/2 z-50 flex w-[min(380px,calc(100vw-32px))] -translate-x-1/2 flex-col-reverse gap-2 outline-none">
        {toasts.map((t) => {
          const type = (t.type as ToastType | undefined) ?? 'info'
          return (
            <BaseToast.Root
              key={t.id}
              toast={t}
              className={cx(
                'flex items-start gap-2.5 rounded-control border border-line bg-card px-3 py-2.5 text-body text-fg shadow-popover outline-none',
                'transition-[opacity,translate,scale] duration-(--zee-motion-toast) ease-(--zee-ease-enter) data-ending-style:translate-y-2 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-(--zee-motion-toast-exit) data-ending-style:ease-(--zee-ease-exit) data-starting-style:translate-y-2 data-starting-style:opacity-0',
              )}
            >
              {ICON[type] && <span className="mt-px flex">{ICON[type]}</span>}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <BaseToast.Title className="font-medium" />
                <BaseToast.Description className="text-label text-fg-muted" />
              </div>
              <BaseToast.Close aria-label="Dismiss" className="-mr-1 grid size-6 place-items-center rounded-inner text-fg-subtle zee-focus hover:bg-hover hover:text-fg">
                <IconClose size={14} />
              </BaseToast.Close>
            </BaseToast.Root>
          )
        })}
      </BaseToast.Viewport>
    </BaseToast.Portal>
  )
}

/** Static toast look, for the gallery (the live ones above use the same classes). */
export function ToastPreview({ title, description, type = 'info' }: { title: string; description?: string; type?: ToastType }) {
  return (
    <div role="status" className="flex items-start gap-2.5 rounded-control border border-line bg-card px-3 py-2.5 text-body text-fg shadow-popover">
      {ICON[type] && <span className="mt-px flex">{ICON[type]}</span>}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        {description && <span className="text-label text-fg-muted">{description}</span>}
      </div>
      <span className="-mr-1 grid size-6 place-items-center rounded-inner text-fg-subtle">
        <IconClose size={14} />
      </span>
    </div>
  )
}
