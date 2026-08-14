import { forwardRef, type InputHTMLAttributes } from 'react'
import clsx from 'clsx'

interface SliderProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'value' | 'onChange'> {
  value: number
  min?: number
  max?: number
  step?: number
  onValueChange: (value: number) => void
  /** Rendered next to the track. Defaults to the raw value. */
  format?: (value: number) => string
}

/**
 * For bounded continuous values (temperature 0–2) where the exact number
 * matters less than where it sits in the range — a number input hides that.
 * The filled portion of the track is drawn with a gradient sized from the
 * current value, which keeps it to one element instead of a stack of divs.
 */
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider(
  { value, min = 0, max = 1, step = 0.01, onValueChange, format, className, disabled, ...props },
  ref,
) {
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100

  return (
    <div className={clsx('flex items-center gap-3', className)}>
      <input
        ref={ref}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(Number(event.target.value))}
        style={{
          background: `linear-gradient(to right, var(--color-cta) ${pct}%, var(--subtle) ${pct}%)`,
        }}
        className={clsx(
          'slider h-1.5 w-full cursor-pointer appearance-none rounded-full outline-offset-4',
          disabled && 'cursor-not-allowed opacity-60',
        )}
        {...props}
      />
      <output className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-[var(--text-muted)]">
        {format ? format(value) : value}
      </output>
    </div>
  )
})
