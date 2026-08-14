import { useId } from 'react'
import clsx from 'clsx'
import { Minus, Plus } from 'lucide-react'

interface NumberStepperProps {
  value: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  invalid?: boolean
  id?: string
  'aria-label'?: string
  onValueChange: (value: number) => void
  className?: string
  /** Rendered inside the control after the number, e.g. "s" for seconds. */
  suffix?: string
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * For small bounded integers (attempts, timeout, concurrency) where the native
 * number spinners are tiny, platform-dependent and easy to miss. Typing still
 * works; the value is only clamped on blur so intermediate states like an
 * empty field or a lone "-" don't get rewritten under the cursor.
 */
export function NumberStepper({
  value,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  disabled = false,
  invalid = false,
  id,
  onValueChange,
  className,
  suffix,
  ...rest
}: NumberStepperProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  const nudge = (delta: number) => onValueChange(clamp(value + delta, min, max))

  return (
    <div
      className={clsx(
        'flex min-h-11 items-center rounded-md border bg-[var(--editor)]',
        'transition-[border-color,box-shadow] duration-[var(--duration-base)]',
        invalid
          ? 'border-[var(--danger)] shadow-[0_0_0_3px_var(--danger-soft)]'
          : 'border-[var(--border)] hover:border-[var(--text-muted)]',
        'focus-within:bg-[var(--panel)]',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <StepButton
        icon={<Minus className="h-4 w-4" strokeWidth={2} aria-hidden />}
        label="Diminuir"
        disabled={disabled || value <= min}
        onClick={() => nudge(-step)}
      />
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (event.target.value !== '' && Number.isFinite(next)) onValueChange(next)
        }}
        onBlur={(event) => {
          const next = Number(event.target.value)
          onValueChange(Number.isFinite(next) && event.target.value !== '' ? clamp(next, min, max) : min)
        }}
        className="w-full min-w-0 [appearance:textfield] border-0 bg-transparent px-1 text-center text-sm tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        {...rest}
      />
      {suffix && (
        <span className="pointer-events-none pr-1 text-xs text-[var(--text-muted)]">{suffix}</span>
      )}
      <StepButton
        icon={<Plus className="h-4 w-4" strokeWidth={2} aria-hidden />}
        label="Aumentar"
        disabled={disabled || value >= max}
        onClick={() => nudge(step)}
      />
    </div>
  )
}

function StepButton({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-[background-color,color,scale] duration-[var(--duration-fast)] ease-out-expo hover:bg-[var(--subtle)] hover:text-[var(--text)] active:scale-90 disabled:pointer-events-none disabled:opacity-30"
    >
      {icon}
    </button>
  )
}
