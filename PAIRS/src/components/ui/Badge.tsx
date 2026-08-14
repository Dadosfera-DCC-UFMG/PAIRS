import type { ReactNode } from 'react'
import clsx from 'clsx'

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const TONE: Record<BadgeTone, string> = {
  neutral: 'border-[var(--border)] bg-[var(--subtle)] text-[var(--text-muted)]',
  success: 'border-[var(--success)]/30 bg-[var(--success-soft)] text-[var(--success)]',
  warning: 'border-[var(--warning)]/30 bg-[var(--warning-soft)] text-[var(--warning)]',
  danger: 'border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]',
  info: 'border-[var(--color-brand-blue)]/30 bg-[var(--color-brand-blue)]/10 text-[var(--color-brand-blue)]',
}

interface BadgeProps {
  tone?: BadgeTone
  icon?: ReactNode
  children: ReactNode
  className?: string
}

/** Replaces the ad-hoc status pills and tinted spans repeated across pages. */
export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}
