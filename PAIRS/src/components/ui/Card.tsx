import type { HTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'

export type CardPadding = 'none' | 'sm' | 'md' | 'lg'

const PADDING: Record<CardPadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: CardPadding
  /** Adds hover feedback. Use for cards that are themselves clickable. */
  interactive?: boolean
}

/**
 * The panel shell that was hand-rolled in every page as
 * `rounded-[14px] border border-[var(--border)] bg-[var(--panel)] p-6`,
 * drifting between 12px and 14px radii along the way.
 */
export function Card({ padding = 'lg', interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-xl border border-[var(--border)] bg-[var(--panel)]',
        PADDING[padding],
        interactive &&
          'cursor-pointer transition-[border-color,box-shadow] duration-[var(--duration-base)] ease-out-expo hover:border-[var(--text-muted)] hover:shadow-[0_2px_10px_rgba(0,0,0,0.06)]',
        className,
      )}
      {...props}
    />
  )
}

interface CardHeaderProps {
  title: ReactNode
  description?: ReactNode
  trailing?: ReactNode
  className?: string
}

export function CardHeader({ title, description, trailing, className }: CardHeaderProps) {
  return (
    <div className={clsx('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        {typeof title === 'string' ? <h2 className="text-base font-semibold">{title}</h2> : title}
        {description && (
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{description}</p>
        )}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2">{trailing}</div>}
    </div>
  )
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('mt-4', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx('mt-5 flex flex-wrap items-center justify-end gap-2', className)}
      {...props}
    />
  )
}
