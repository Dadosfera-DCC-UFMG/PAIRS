import clsx from 'clsx'

interface SkeletonProps {
  className?: string
  /** Number of stacked lines. The last one is shortened to look like text. */
  lines?: number
}

/**
 * Placeholder for content being fetched, replacing the bare "Carregando…"
 * text. Keeps the layout at roughly its final size so the page doesn't jump
 * when data lands.
 */
export function Skeleton({ className, lines }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <div className="flex flex-col gap-2" role="status" aria-label="Carregando">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton
            key={index}
            className={clsx('h-4', index === lines - 1 && 'w-2/3', className)}
          />
        ))}
      </div>
    )
  }

  return (
    <div
      aria-hidden
      className={clsx(
        'rounded-sm bg-[var(--subtle)]',
        // The sweep needs a wide gradient that the keyframe slides across;
        // background-size is what makes background-position animate visibly.
        'bg-[linear-gradient(90deg,var(--subtle)_25%,var(--border)_50%,var(--subtle)_75%)] bg-[length:200%_100%]',
        'motion-safe:animate-shimmer',
        className,
      )}
    />
  )
}
