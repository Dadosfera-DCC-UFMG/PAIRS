import { useState } from 'react'
import clsx from 'clsx'
import { Check, Copy, Info, TriangleAlert } from 'lucide-react'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface ErrorMessageProps {
  title: string
  /** The error text. Clamped to a few lines; the full text lives in the dialog. */
  description?: string
  /** Everything the backend sent. Defaults to the description. */
  full?: string
  tone?: 'danger' | 'warning'
  className?: string
}

/**
 * Backend failures are long, and pasting one raw into the page buries the one
 * sentence a curator needs behind a wall of provider JSON. This leads with a
 * title, clamps the message, and puts the untouched text one click away.
 */
export function ErrorMessage({
  title,
  description,
  full,
  tone = 'danger',
  className,
}: ErrorMessageProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const fullText = full ?? description ?? title

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard access can be denied; the text is selectable either way.
    }
  }

  const accent = tone === 'danger' ? 'var(--danger)' : 'var(--warning)'

  return (
    <div className={clsx('text-sm', className)}>
      <div className="flex items-start gap-2">
        <TriangleAlert
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: accent }}
          strokeWidth={2}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium" style={{ color: accent }}>
            {title}
          </p>
          {description && (
            // line-clamp keeps the layout stable no matter how long the
            // message is, without cutting the text itself.
            <p className="mt-1 line-clamp-3 leading-6 break-words text-[var(--text-muted)]">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ver mensagem completa"
          title="Ver mensagem completa"
          className="-mt-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xs text-[var(--text-muted)] transition-[background-color,color,scale] duration-[var(--duration-fast)] ease-out-expo hover:bg-[var(--subtle)] hover:text-[var(--text)] active:scale-90"
        >
          <Info className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={title}
        footer={
          <>
            <Button variant="ghost" onClick={copy}>
              {copied ? (
                <Check className="h-4 w-4" strokeWidth={2} aria-hidden />
              ) : (
                <Copy className="h-4 w-4" strokeWidth={2} aria-hidden />
              )}
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
            <Button variant="cta" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </>
        }
      >
        <pre className="max-h-[50vh] overflow-auto rounded-md border border-[var(--border)] bg-[var(--editor)] p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap">
          {fullText}
        </pre>
      </Dialog>
    </div>
  )
}
