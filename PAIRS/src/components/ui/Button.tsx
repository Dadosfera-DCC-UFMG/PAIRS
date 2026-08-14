import { forwardRef, type ButtonHTMLAttributes } from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

export type ButtonVariant = 'cta' | 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid'
export type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANT: Record<ButtonVariant, string> = {
  cta:
    'bg-[var(--color-cta)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.16)] hover:bg-[var(--color-cta-hover)] disabled:hover:bg-[var(--color-cta)]',
  primary:
    'bg-[var(--color-brand-blue)] text-white hover:brightness-90 disabled:hover:brightness-100',
  secondary: 'border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--subtle)]',
  ghost: 'text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text)]',
  danger:
    'text-[var(--text-muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] active:bg-[var(--danger)]/15',
  'danger-solid': 'bg-[var(--danger)] text-white hover:brightness-110',
}

// Only the filled variants lift on hover — a ghost button growing under the
// cursor reads as a glitch, since it has no edge to anchor the movement.
const LIFTS: Record<ButtonVariant, boolean> = {
  cta: true,
  primary: true,
  secondary: false,
  ghost: false,
  danger: false,
  'danger-solid': true,
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-base',
}

const ICON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 w-8 p-0',
  md: 'h-11 w-11 p-0',
  lg: 'h-12 w-12 p-0',
}

const SPINNER: Record<ButtonSize, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-4.5 w-4.5',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Shows a spinner and blocks interaction without collapsing the button's width. */
  loading?: boolean
  /** Square button sized for a single icon. Pass `aria-label` when using it. */
  iconOnly?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    iconOnly = false,
    className = '',
    type = 'button',
    disabled,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium',
        // `scale` must be listed on its own: Tailwind v4 writes scale/translate
        // to the individual properties, not to `transform`, so a transition
        // that only names `transform` never animates the press-down.
        'transition-[background-color,border-color,color,box-shadow,opacity,scale,filter]',
        'duration-150 ease-out-expo active:scale-[0.96]',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        LIFTS[variant] && 'hover:scale-[1.02] disabled:hover:scale-100',
        VARIANT[variant],
        iconOnly ? ICON_SIZE[size] : SIZE[size],
        className,
      )}
      {...props}
    >
      {/* The label keeps its box while loading so the button never resizes
          mid-click; the spinner is overlaid rather than swapped in. */}
      <span className={clsx('inline-flex items-center justify-center gap-2', loading && 'invisible')}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Loader2 className={clsx(SPINNER[size], 'animate-spin')} strokeWidth={2} aria-hidden />
        </span>
      )}
    </button>
  )
})
