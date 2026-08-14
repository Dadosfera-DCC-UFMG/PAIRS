import type { ReactNode } from 'react'
import clsx from 'clsx'

interface ListItemProps {
  selected?: boolean
  disabled?: boolean
  leading?: ReactNode
  trailing?: ReactNode
  title?: ReactNode
  subtitle?: ReactNode
  /**
   * Replaces title/subtitle. Rows that carry status badges or two-column
   * meta lines need their own body; they still get the shared shell —
   * radius, selected ring, hover and press feedback — from this component.
   */
  children?: ReactNode
  /** `step` matches the pipeline pages, which treat the list as progress. */
  current?: 'true' | 'step'
  align?: 'start' | 'center'
  onClick?: () => void
  className?: string
}

/**
 * The selectable row of a master list. This exact markup was copy-pasted into
 * four pages (questions, SQL review, paraphrase, agent configurations) with
 * small divergences each time; the inset ring is used instead of a border so
 * selecting a row never shifts its neighbours by a pixel.
 */
export function ListItem({
  selected = false,
  disabled = false,
  leading,
  trailing,
  title,
  subtitle,
  children,
  current = 'true',
  align = 'center',
  onClick,
  className,
}: ListItemProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-current={selected ? current : undefined}
      onClick={onClick}
      className={clsx(
        'flex w-full gap-3 rounded-md px-3 py-2.5 text-left',
        align === 'center' ? 'items-center' : 'items-start',
        'transition-[background-color,box-shadow,scale] duration-[var(--duration-fast)] ease-out-expo',
        'active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        selected
          ? 'bg-[var(--subtle)] shadow-[inset_0_0_0_1px_var(--border)]'
          : 'hover:bg-[var(--subtle)]/60',
        className,
      )}
    >
      {leading && <span className="shrink-0 text-[var(--text-muted)]">{leading}</span>}
      <span className="min-w-0 flex-1">
        {children ?? (
          <>
            <span className="block truncate text-sm font-medium">{title}</span>
            {subtitle && (
              <span className="block truncate text-xs text-[var(--text-muted)]">{subtitle}</span>
            )}
          </>
        )}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
    </button>
  )
}
