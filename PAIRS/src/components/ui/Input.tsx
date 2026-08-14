import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'

// One visual language for every text input in the app — replaces raw
// Tailwind-default <input>/<textarea> elements, which look inconsistent
// (some bordered, some not, mismatched radii/padding) scattered across pages.
const FIELD =
  'w-full rounded-md border border-[var(--border)] bg-[var(--editor)] text-[var(--text)] placeholder:text-[var(--text-muted)]/70 hover:border-[var(--text-muted)] focus:bg-[var(--panel)] disabled:cursor-not-allowed disabled:opacity-60'

export type ControlSize = 'sm' | 'md'

const CONTROL_SIZE: Record<ControlSize, string> = {
  sm: 'min-h-9 px-2.5 py-1.5 text-sm',
  md: 'min-h-11 px-3.5 py-2.5 text-sm',
}

// Invalid state is a border swap plus a soft ring, not a colour-only cue —
// the ring survives themes where the border is already low-contrast.
const INVALID =
  'border-[var(--danger)] hover:border-[var(--danger)] shadow-[0_0_0_3px_var(--danger-soft)]'

interface ControlProps {
  invalid?: boolean
  sizeVariant?: ControlSize
}

function controlClass(
  invalid: boolean | undefined,
  size: ControlSize,
  extra?: string,
  className?: string,
) {
  return clsx(FIELD, CONTROL_SIZE[size], invalid && INVALID, extra, className)
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & ControlProps
>(function Input({ className, invalid, sizeVariant = 'md', ...props }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={controlClass(invalid, sizeVariant, undefined, className)}
      {...props}
    />
  )
})

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & ControlProps
>(function Textarea({ className, invalid, sizeVariant = 'md', ...props }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={controlClass(invalid, sizeVariant, 'resize-y leading-6', className)}
      {...props}
    />
  )
})

/**
 * The native select arrow is drawn by the OS and is the single most
 * out-of-place element in the UI (different shape and colour per platform).
 * `appearance-none` plus an overlaid lucide chevron makes it match the rest.
 */
export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & ControlProps
>(function Select({ className, invalid, sizeVariant = 'md', ...props }, ref) {
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={controlClass(invalid, sizeVariant, 'appearance-none pr-9', className)}
        {...props}
      />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        strokeWidth={2}
        aria-hidden
      />
    </div>
  )
})

interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  /** Validation message. Replaces the hint and marks the row as errored. */
  error?: string
  required?: boolean
  trailing?: ReactNode
  children: ReactNode
  className?: string
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  trailing,
  children,
  className,
}: FieldProps) {
  const message = error ?? hint

  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
          {required && (
            <span className="ml-0.5 text-[var(--danger)]" aria-hidden>
              *
            </span>
          )}
        </label>
        {trailing}
      </div>
      {children}
      {message && (
        <p
          role={error ? 'alert' : undefined}
          className={clsx('text-xs', error ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]')}
        >
          {message}
        </p>
      )}
    </div>
  )
}

interface FileFieldProps {
  label: string
  accept?: string
  required?: boolean
  fileName?: string | null
  onFile: (file: File | undefined) => void
}

export function FileField({ label, accept, required, fileName, onFile }: FileFieldProps) {
  return (
    <label className="group flex cursor-pointer flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      <span className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-dashed border-[var(--border)] bg-[var(--editor)] px-3.5 py-2.5 transition-colors duration-[var(--duration-base)] group-hover:border-[var(--color-brand-blue)]">
        <span className={clsx('truncate', !fileName && 'text-[var(--text-muted)]')}>
          {fileName ?? 'Nenhum arquivo selecionado'}
        </span>
        <span className="shrink-0 rounded-xs border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-xs font-medium">
          Procurar
        </span>
      </span>
      <input
        type="file"
        accept={accept}
        required={required && !fileName}
        onChange={(event) => onFile(event.target.files?.[0])}
        className="sr-only"
      />
    </label>
  )
}
