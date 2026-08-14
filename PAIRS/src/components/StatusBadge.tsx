import { CheckCircle2, CircleDashed, RotateCcw, XCircle } from 'lucide-react'
import type { CurationStatus } from '../api/types'

const LABEL: Record<CurationStatus, string> = {
  approved: 'Aprovado',
  rejected: 'Rejeitado',
  pending: 'Aguardando revisão',
}

const STYLE: Record<CurationStatus, string> = {
  approved: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  rejected: 'bg-red-500/10 text-red-700 dark:text-red-300',
  pending: 'bg-[var(--subtle)] text-[var(--text-muted)]',
}

const ICON: Record<CurationStatus, typeof CheckCircle2> = {
  approved: CheckCircle2,
  rejected: XCircle,
  pending: CircleDashed,
}

export function StatusBadge({ status, dirty = false }: { status: CurationStatus; dirty?: boolean }) {
  if (dirty) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
        <RotateCcw className="h-3 w-3" strokeWidth={2} aria-hidden />
        <span>Alterado</span>
      </span>
    )
  }

  const Icon = ICON[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STYLE[status]}`}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      <span>{LABEL[status]}</span>
    </span>
  )
}
