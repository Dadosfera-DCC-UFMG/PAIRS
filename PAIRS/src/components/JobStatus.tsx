import { AlertTriangle, RotateCcw, X } from 'lucide-react'
import type { JobResponse } from '../api/types'
import { Button } from './ui/Button'

interface JobFailureProps {
  job: JobResponse | null
  onRetry: () => void
  onDismiss: () => void
}

/**
 * A failed generation used to exist only as a toast, which took the server's
 * explanation with it after four seconds and left the user staring at a
 * re-enabled button with no idea why. This keeps the reason on screen until
 * it's acted on.
 */
export function JobFailure({ job, onRetry, onDismiss }: JobFailureProps) {
  if (!job) return null

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" strokeWidth={2} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--danger)]">A geração falhou</p>
        <p className="mt-1 break-words text-sm leading-6 text-[var(--text-muted)]">
          {job.error ?? 'O servidor não informou o motivo.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Tentar novamente
        </Button>
      </div>
      <Button variant="ghost" size="sm" iconOnly onClick={onDismiss} aria-label="Dispensar erro">
        <X className="h-4 w-4" strokeWidth={2} />
      </Button>
    </div>
  )
}
