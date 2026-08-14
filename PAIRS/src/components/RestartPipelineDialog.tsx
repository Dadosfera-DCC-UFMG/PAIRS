// Reached the end with everything approved — offer two ways to keep going:
// start a brand new session, or go add more on top of what's already here.
// Three real choices, so this doesn't fit the plain yes/no ConfirmDialog.

import { Layers, RotateCcw } from 'lucide-react'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'

interface RestartPipelineDialogProps {
  open: boolean
  onCancel: () => void
  onFresh: () => void
  onIncremental: () => void
}

export function RestartPipelineDialog({
  open,
  onCancel,
  onFresh,
  onIncremental,
}: RestartPipelineDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      size="md"
      title="Continuar de que jeito?"
      description="Tudo já está aprovado. Escolha como seguir."
      footer={
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <ChoiceButton
          onClick={onIncremental}
          icon={
            <Layers
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-blue)]"
              strokeWidth={2}
              aria-hidden
            />
          }
          title="Adicionar mais"
          description="Mantém tudo que já existe e volta para gerar mais consultas."
          hoverBorder="hover:border-[var(--color-brand-blue)]"
        />
        <ChoiceButton
          onClick={onFresh}
          icon={
            <RotateCcw
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]"
              strokeWidth={2}
              aria-hidden
            />
          }
          title="Nova sessão do zero"
          description="Encerra esta sessão. Nada do que foi gerado aqui é reaproveitado."
          hoverBorder="hover:border-[var(--danger)]"
        />
      </div>
    </Dialog>
  )
}

function ChoiceButton({
  onClick,
  icon,
  title,
  description,
  hoverBorder,
}: {
  onClick: () => void
  icon: React.ReactNode
  title: string
  description: string
  hoverBorder: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-start gap-3 rounded-md border border-[var(--border)] bg-[var(--editor)] p-3.5 text-left transition-[border-color,background-color,scale] duration-[var(--duration-fast)] ease-out-expo active:scale-[0.99] ${hoverBorder}`}
    >
      {icon}
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-[var(--text-muted)]">{description}</span>
      </span>
    </button>
  )
}
