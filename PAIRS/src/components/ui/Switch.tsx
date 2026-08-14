import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import clsx from 'clsx'

interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label?: ReactNode
  hint?: ReactNode
}

/**
 * For settings that take effect immediately (an agent being enabled), where a
 * checkbox would read as "pending save". Same hidden-input + peer technique as
 * Checkbox so keyboard and form behaviour stay native.
 */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, hint, className, disabled, ...props },
  ref,
) {
  return (
    <label
      className={clsx(
        'group flex items-center gap-3 text-sm',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <input
        ref={ref}
        type="checkbox"
        role="switch"
        disabled={disabled}
        className="peer sr-only"
        {...props}
      />
      <span
        aria-hidden
        className={clsx(
          'relative h-6 w-10 shrink-0 rounded-full border border-[var(--border)] bg-[var(--subtle)]',
          'transition-colors duration-[var(--duration-base)] ease-out-expo',
          'peer-checked:border-[var(--color-cta)] peer-checked:bg-[var(--color-cta)]',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)]',
          'peer-checked:[&>span]:translate-x-4',
          !disabled && 'group-hover:border-[var(--text-muted)]',
        )}
      >
        <span className="absolute top-1/2 left-0.5 h-4 w-4 -translate-y-1/2 rounded-full bg-[var(--panel)] shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-[var(--duration-base)] ease-out-expo" />
      </span>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="font-medium">{label}</span>}
          {hint && <span className="mt-0.5 block text-xs text-[var(--text-muted)]">{hint}</span>}
        </span>
      )}
    </label>
  )
})
