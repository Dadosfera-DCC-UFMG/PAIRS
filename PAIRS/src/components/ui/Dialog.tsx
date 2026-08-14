import { useEffect, useId, useRef, type ReactNode } from 'react'
import clsx from 'clsx'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  /** Icon slot to the left of the title, e.g. a destructive warning badge. */
  icon?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** `alertdialog` for confirmations that interrupt, `dialog` otherwise. */
  role?: 'dialog' | 'alertdialog'
  size?: 'sm' | 'md'
  className?: string
}

const SIZE = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
}

/**
 * Modal shell shared by ConfirmDialog and the app's other dialogs, which each
 * re-implemented the backdrop, escape handling and panel styling.
 *
 * Focus is moved into the panel on open and returned to the previously focused
 * element on close, and Tab is wrapped inside the panel — without that, tabbing
 * walks into the page behind the backdrop, which is reachable but invisible.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  role = 'dialog',
  size = 'sm',
  className,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)
  const titleId = useId()

  useEffect(() => {
    if (!open) return

    restoreRef.current = document.activeElement as HTMLElement | null
    panelRef.current?.focus()

    function focusable() {
      if (!panelRef.current) return [] as HTMLElement[]
      return Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      restoreRef.current?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm motion-safe:animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className={clsx(
          'w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 shadow-xl outline-none',
          'motion-safe:animate-pop-in',
          SIZE[size],
          className,
        )}
      >
        <div className="flex items-start gap-3">
          {icon}
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            {description && (
              <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{description}</p>
            )}
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}
