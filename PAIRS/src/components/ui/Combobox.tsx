import { useEffect, useId, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'

export interface ComboboxOption {
  value: string
  label?: string
  description?: string
}

interface ComboboxProps {
  value: string
  options: ComboboxOption[]
  onValueChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  id?: string
  className?: string
  emptyLabel?: string
}

/**
 * Suggestions plus free text. `<datalist>` does this natively but renders
 * differently in every browser and can't show descriptions, so the list is
 * drawn here. Free typing is deliberate: the API validates the provider id but
 * accepts any model string, so the option list is a shortcut, not a whitelist.
 */
export function Combobox({
  value,
  options,
  onValueChange,
  placeholder,
  disabled = false,
  invalid = false,
  id,
  className,
  emptyLabel = 'Nenhuma sugestão',
}: ComboboxProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const listId = `${generatedId}-list`

  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const query = value.trim().toLowerCase()
    if (!query) return options
    return options.filter((option) =>
      `${option.value} ${option.label ?? ''}`.toLowerCase().includes(query),
    )
  }, [options, value])

  // Keep the highlight in range when filtering shrinks the list.
  useEffect(() => {
    setActive((current) => (current >= filtered.length ? 0 : current))
  }, [filtered.length])

  // Clicking anywhere else commits whatever was typed and closes the list.
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function commit(option: ComboboxOption) {
    onValueChange(option.value)
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      if (filtered.length === 0) return
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => (current + delta + filtered.length) % filtered.length)
      return
    }
    if (event.key === 'Enter' && open && filtered[active]) {
      event.preventDefault()
      commit(filtered[active])
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      return
    }
    if (event.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={rootRef} className={clsx('relative', className)}>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          onValueChange(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={clsx(
          'min-h-11 w-full rounded-md border bg-[var(--editor)] py-2.5 pr-9 pl-3.5 text-sm text-[var(--text)]',
          'placeholder:text-[var(--text-muted)]/70 focus:bg-[var(--panel)]',
          'disabled:cursor-not-allowed disabled:opacity-60',
          invalid
            ? 'border-[var(--danger)] shadow-[0_0_0_3px_var(--danger-soft)]'
            : 'border-[var(--border)] hover:border-[var(--text-muted)]',
        )}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={open ? 'Fechar sugestões' : 'Abrir sugestões'}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text)] disabled:pointer-events-none"
      >
        <ChevronDown
          className={clsx(
            'h-4 w-4 transition-transform duration-[var(--duration-base)] ease-out-expo',
            open && 'rotate-180',
          )}
          strokeWidth={2}
          aria-hidden
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-[var(--border)] bg-[var(--panel)] p-1 shadow-lg motion-safe:animate-pop-in"
        >
          {filtered.length === 0 && (
            <li className="px-3 py-2 text-sm text-[var(--text-muted)]">{emptyLabel}</li>
          )}
          {filtered.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              // pointerdown, not click: the input's blur would otherwise close
              // the list before the click lands.
              onPointerDown={(event) => {
                event.preventDefault()
                commit(option)
              }}
              onPointerEnter={() => setActive(index)}
              className={clsx(
                'cursor-pointer rounded-xs px-3 py-2 text-sm',
                index === active ? 'bg-[var(--subtle)]' : 'bg-transparent',
              )}
            >
              <span className="block truncate font-medium">{option.label ?? option.value}</span>
              {option.description && (
                <span className="block truncate text-xs text-[var(--text-muted)]">
                  {option.description}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
