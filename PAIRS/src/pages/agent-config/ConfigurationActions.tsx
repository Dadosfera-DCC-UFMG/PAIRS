import { useState } from 'react'
import { Archive, Pencil, Star } from 'lucide-react'
import { ApiError } from '../../api/client'
import {
  useArchiveAgentConfiguration,
  useUpdateAgentConfiguration,
} from '../../api/queries'
import { showToast } from '../../components/Toast'
import { Button, Dialog, Field, Input, Textarea, useConfirm } from '../../components/ui'
import type { AgentConfiguration } from '../../api/types'

interface ConfigurationActionsProps {
  detail: AgentConfiguration
  /** Called after the configuration stops being selectable (archived). */
  onArchived: () => void
}

export function ConfigurationActions({ detail, onArchived }: ConfigurationActionsProps) {
  const update = useUpdateAgentConfiguration()
  const archive = useArchiveAgentConfiguration()
  const { confirm, dialog } = useConfirm()

  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(detail.name)
  const [description, setDescription] = useState(detail.description ?? '')

  function openRename() {
    setName(detail.name)
    setDescription(detail.description ?? '')
    setRenaming(true)
  }

  // Reached both from the form's submit and from the dialog footer button,
  // which is outside the form element.
  async function handleRename(event?: React.SyntheticEvent) {
    event?.preventDefault()
    if (!name.trim()) return
    try {
      await update.mutateAsync({
        configurationId: detail.id,
        name: name.trim(),
        description: description.trim() || null,
      })
      setRenaming(false)
      showToast('Configuração atualizada.', 'success')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível atualizar.', 'error')
    }
  }

  async function handleSetDefault() {
    try {
      await update.mutateAsync({ configurationId: detail.id, is_default: true })
      showToast('Configuração definida como padrão.', 'success')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível atualizar.', 'error')
    }
  }

  async function handleArchive() {
    const ok = await confirm({
      title: `Arquivar "${detail.name}"?`,
      description:
        'Ela deixa de aparecer na lista e não pode mais ser editada nem escolhida por novas sessões.',
      confirmLabel: 'Arquivar',
      destructive: true,
    })
    if (!ok) return
    try {
      await archive.mutateAsync(detail.id)
      showToast('Configuração arquivada.', 'success')
      onArchived()
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível arquivar.', 'error')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" onClick={openRename}>
        <Pencil className="h-3.5 w-3.5" aria-hidden />
        Renomear
      </Button>
      {!detail.is_default && (
        <Button size="sm" variant="ghost" onClick={handleSetDefault} loading={update.isPending}>
          <Star className="h-3.5 w-3.5" aria-hidden />
          Definir como padrão
        </Button>
      )}
      <Button
        size="sm"
        variant="danger"
        onClick={handleArchive}
        loading={archive.isPending}
        // The API refuses to archive the default configuration; saying so up
        // front beats letting a 409 be the first the user hears of it.
        disabled={detail.is_default}
        title={
          detail.is_default
            ? 'A configuração padrão não pode ser arquivada. Defina outra como padrão primeiro.'
            : undefined
        }
      >
        <Archive className="h-3.5 w-3.5" aria-hidden />
        Arquivar
      </Button>

      <Dialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Renomear configuração"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(false)} disabled={update.isPending}>
              Cancelar
            </Button>
            <Button
              variant="cta"
              onClick={() => handleRename()}
              loading={update.isPending}
              disabled={!name.trim()}
            >
              Salvar
            </Button>
          </>
        }
      >
        <form onSubmit={handleRename} className="space-y-3">
          <Field label="Nome" htmlFor="rename-name" required>
            <Input
              id="rename-name"
              autoFocus
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Descrição" htmlFor="rename-description">
            <Textarea
              id="rename-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          {/* Submits the form on Enter without adding a visible second button. */}
          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden />
        </form>
      </Dialog>
      {dialog}
    </div>
  )
}
