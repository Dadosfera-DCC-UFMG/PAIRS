import { useRef, useState } from 'react'
import clsx from 'clsx'
import { X } from 'lucide-react'

interface TagInputProps {
  value: string[]
  onValueChange: (value: string[]) => void
  placeholder?: string
  disabled?: boolean
  id?: string
  className?: string
}

/** Free-form string sets (agent tags). Commits on Enter, comma or blur. */
export function TagInput({
  value,
  onValueChange,
  placeholder = 'Adicionar e pressionar Enter',
  disabled = false,
  id,
  className,
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function add(raw: string) {
    const tag = raw.trim()
    setDraft('')
    if (!tag || value.includes(tag)) return
    onValueChange([...value, tag])
  }

  function remove(tag: string) {
    onValueChange(value.filter((item) => item !== tag))
  }

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={clsx(
        'flex min-h-11 flex-wrap items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--editor)] px-2 py-1.5',
        'transition-[border-color] duration-[var(--duration-base)]',
        'focus-within:bg-[var(--panel)]',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-text hover:border-[var(--text-muted)]',
        className,
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-xs border border-[var(--border)] bg-[var(--panel)] py-0.5 pr-1 pl-2 text-xs font-medium motion-safe:animate-pop-in"
        >
          {tag}
          <button
            type="button"
            disabled={disabled}
            aria-label={`Remover ${tag}`}
            onClick={() => remove(tag)}
            className="rounded-full p-0.5 text-[var(--text-muted)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
          >
            <X className="h-3 w-3" strokeWidth={2.5} aria-hidden />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        id={id}
        value={draft}
        disabled={disabled}
        placeholder={value.length === 0 ? placeholder : ''}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => add(draft)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault()
            add(draft)
            return
          }
          // Backspace on an empty field pops the last tag — the expected
          // shortcut in every tag field, and the only way to undo by keyboard.
          if (event.key === 'Backspace' && draft === '' && value.length > 0) {
            remove(value[value.length - 1])
          }
        }}
        className="min-w-24 flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-[var(--text-muted)]/70"
      />
    </div>
  )
}
