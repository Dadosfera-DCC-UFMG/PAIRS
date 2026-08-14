import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import clsx from 'clsx'
import { Check, Minus } from 'lucide-react'

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label?: ReactNode
  hint?: ReactNode
  indeterminate?: boolean
}

/**
 * The native checkbox can't be styled consistently across platforms, so the
 * real input stays in the DOM (keyboard, form semantics, focus) but is made
 * invisible and a sibling box is painted in its place via peer-* variants.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, hint, indeterminate = false, className, disabled, ...props },
  ref,
) {
  return (
    <label
      className={clsx(
        'group flex items-start gap-2.5 text-sm',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <input
        ref={ref}
        type="checkbox"
        disabled={disabled}
        aria-checked={indeterminate ? 'mixed' : undefined}
        className="peer sr-only"
        {...props}
      />
      <span
        aria-hidden
        className={clsx(
          'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--editor)]',
          'transition-[background-color,border-color] duration-[var(--duration-fast)] ease-out-expo',
          'peer-checked:border-[var(--color-cta)] peer-checked:bg-[var(--color-cta)] peer-checked:text-white',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)]',
          // The mark scales in with the checked state instead of appearing
          // instantly. Driven from here because the icon is a child of this
          // box, not a sibling of the input, so peer-* can't reach it directly.
          'peer-checked:[&>svg]:scale-100 peer-checked:[&>svg]:opacity-100',
          !disabled && 'group-hover:border-[var(--text-muted)]',
        )}
      >
        {indeterminate ? (
          <Minus
            className="h-3 w-3 scale-0 text-white opacity-0 transition-[scale,opacity] duration-[var(--duration-fast)] ease-out-expo"
            strokeWidth={3}
          />
        ) : (
          <Check
            className="h-3 w-3 scale-0 opacity-0 transition-[scale,opacity] duration-[var(--duration-fast)] ease-out-expo"
            strokeWidth={3}
          />
        )}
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
