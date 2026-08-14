import { AlertTriangle, Check, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      title={title}
      description={description}
      icon={
        destructive ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
            <AlertTriangle className="h-4 w-4" strokeWidth={2} aria-hidden />
          </span>
        ) : undefined
      }
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger-solid' : 'cta'}
            onClick={onConfirm}
            loading={busy}
          >
            {destructive ? (
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden />
            ) : (
              <Check className="h-4 w-4" strokeWidth={2} aria-hidden />
            )}
            {confirmLabel}
          </Button>
        </>
      }
    />
  )
}
