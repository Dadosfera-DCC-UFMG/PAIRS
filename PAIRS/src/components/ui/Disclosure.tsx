import { useId, type ReactNode } from 'react'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'

interface DisclosureProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  /** Shown in the header next to the title — a collapsed summary, badges, etc. */
  trailing?: ReactNode
  children: ReactNode
  className?: string
  headerClassName?: string
  bodyClassName?: string
}

/**
 * Wraps the `.disclosure` grid-rows technique from index.css so callers stop
 * reaching for `<details>` (which cannot animate) or re-deriving the markup.
 *
 * The body stays mounted while collapsed — that is what makes the height
 * transition possible at all — and is hidden from assistive tech and tab order
 * via `inert` rather than being unmounted.
 *
 * Never put a border on the element with `.disclosure-inner`: at 0fr the row
 * has no height but a border still paints, leaving a visible line. Borders go
 * on a child inside it, which the parent's overflow actually clips.
 */
export function Disclosure({
  open,
  onOpenChange,
  title,
  trailing,
  children,
  className,
  headerClassName,
  bodyClassName,
}: DisclosureProps) {
  const id = useId()
  const bodyId = `${id}-body`

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className={clsx(
          'flex w-full items-center gap-3 rounded-md px-3 py-3 text-left',
          'transition-colors duration-[var(--duration-fast)] hover:bg-[var(--subtle)]/60',
          headerClassName,
        )}
      >
        <ChevronRight
          className={clsx(
            'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--duration-base)] ease-out-expo',
            open && 'rotate-90',
          )}
          strokeWidth={2}
          aria-hidden
        />
        <span className="min-w-0 flex-1">{title}</span>
        {trailing && <span className="flex shrink-0 items-center gap-2">{trailing}</span>}
      </button>
      <div className="disclosure" data-open={open}>
        <div className="disclosure-inner" id={bodyId} inert={!open || undefined}>
          <div className={clsx('px-3 pt-1 pb-3', bodyClassName)}>{children}</div>
        </div>
      </div>
    </div>
  )
}
