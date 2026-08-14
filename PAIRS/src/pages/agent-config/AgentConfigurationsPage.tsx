import { useState } from 'react'
import { ArrowLeft, Copy, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../../api/client'
import {
  useAgentConfiguration,
  useAgentConfigurations,
  useCreateAgentConfiguration,
  useDuplicateAgentConfiguration,
} from '../../api/queries'
import { showToast } from '../../components/Toast'
import { Button, Card, useConfirm } from '../../components/ui'
import { ConfigurationEditor, EditorSkeleton } from './ConfigurationEditor'
import { ConfigurationList } from './ConfigurationList'

export function AgentConfigurationsPage() {
  const navigate = useNavigate()
  const { confirm, dialog } = useConfirm()
  const configurationsQuery = useAgentConfigurations()
  const create = useCreateAgentConfiguration()
  const duplicate = useDuplicateAgentConfiguration()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [dirty, setDirty] = useState(false)

  const configurations = configurationsQuery.data ?? []
  const effectiveId = selectedId ?? configurations[0]?.id ?? null
  const detailQuery = useAgentConfiguration(effectiveId)

  async function canLeaveDraft() {
    if (!dirty) return true
    return confirm({
      title: 'Descartar as alterações não salvas?',
      description: 'O rascunho desta configuração será perdido.',
      confirmLabel: 'Descartar',
      destructive: true,
    })
  }

  async function selectConfiguration(configurationId: string) {
    if (configurationId === effectiveId) return
    if (!(await canLeaveDraft())) return
    setDirty(false)
    setSelectedId(configurationId)
  }

  // The back link has to wait on an async confirmation, so navigation is
  // driven manually instead of letting the <Link> follow through.
  async function handleBack(event: React.MouseEvent) {
    event.preventDefault()
    if (!(await canLeaveDraft())) return
    setDirty(false)
    navigate('/app')
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    if (!(await canLeaveDraft())) return
    try {
      const created = await create.mutateAsync({
        name: name.trim(),
        description: description || null,
      })
      setDirty(false)
      setSelectedId(created.id)
      setCreating(false)
      setName('')
      setDescription('')
      showToast('Configuração criada.', 'success')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível criar.', 'error')
    }
  }

  async function handleDuplicate() {
    if (!effectiveId) return
    if (!(await canLeaveDraft())) return
    try {
      const created = await duplicate.mutateAsync(effectiveId)
      setDirty(false)
      setSelectedId(created.id)
      showToast('Configuração duplicada.', 'success')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível duplicar.', 'error')
    }
  }

  return (
    <div className="min-h-full bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-4 md:px-8">
          <div className="flex items-center gap-4">
            <Button variant="ghost" iconOnly aria-label="Voltar ao início" onClick={handleBack}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <span className="font-display font-semibold">PAIRS</span>
              <p className="text-xs text-[var(--text-muted)]">Configurações de agentes</p>
            </div>
          </div>
          <Button
            variant="secondary"
            disabled={configurationsQuery.isPending || configurationsQuery.isError || configurations.length === 0}
            onClick={() => setCreating((value) => !value)}
          >
            <Plus className="h-4 w-4" />
            Nova configuração
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-8 px-4 py-8 md:px-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        {configurationsQuery.isError ? (
          <Card
            padding="md"
            role="alert"
            className="min-w-0 border-[var(--danger)]/30 bg-[var(--danger-soft)] lg:col-span-2"
          >
            <p className="text-sm font-medium text-[var(--danger)]">
              Não foi possível carregar as configurações.
            </p>
            <p className="mt-1 max-w-xl text-sm leading-6 text-[var(--text-muted)]">
              A lista e o editor ficam indisponíveis até que a conexão com o serviço seja restabelecida.
            </p>
            <Button
              className="mt-4"
              size="sm"
              onClick={() => configurationsQuery.refetch()}
              loading={configurationsQuery.isFetching}
            >
              Tentar novamente
            </Button>
          </Card>
        ) : !configurationsQuery.isPending && configurations.length === 0 ? (
          <Card padding="md" role="status" className="min-w-0 lg:col-span-2">
            <p className="text-sm font-medium">Nenhuma configuração ativa encontrada.</p>
            <p className="mt-1 max-w-xl text-sm leading-6 text-[var(--text-muted)]">
              Uma configuração base precisa existir no servidor antes que novas cópias possam ser criadas.
            </p>
            <Button
              className="mt-4"
              size="sm"
              onClick={() => configurationsQuery.refetch()}
              loading={configurationsQuery.isFetching}
            >
              Verificar novamente
            </Button>
          </Card>
        ) : (
          <>
            <aside className="min-w-0 lg:sticky lg:top-8">
              <ConfigurationList
                configurations={configurations}
                selectedId={effectiveId}
                loading={configurationsQuery.isPending}
                error={false}
                onRetry={() => configurationsQuery.refetch()}
                onSelect={selectConfiguration}
                creating={creating}
                name={name}
                description={description}
                onNameChange={setName}
                onDescriptionChange={setDescription}
                onSubmit={handleCreate}
                submitting={create.isPending}
              />

              {effectiveId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDuplicate}
                  loading={duplicate.isPending}
                  className="mt-6 w-full"
                >
                  <Copy className="h-4 w-4" />
                  Duplicar selecionada
                </Button>
              )}
            </aside>

            {configurationsQuery.isPending ? (
              <EditorSkeleton />
            ) : detailQuery.isError ? (
              <Card padding="md" role="alert" className="min-w-0 border-[var(--danger)]/30 bg-[var(--danger-soft)]">
                <p className="text-sm font-medium">Não foi possível carregar esta configuração.</p>
                <Button
                  className="mt-3"
                  size="sm"
                  onClick={() => detailQuery.refetch()}
                  loading={detailQuery.isFetching}
                >
                  Tentar novamente
                </Button>
              </Card>
            ) : detailQuery.data ? (
              <ConfigurationEditor
                detail={detailQuery.data}
                onDirtyChange={setDirty}
                onArchived={() => {
                  setDirty(false)
                  setSelectedId(null)
                }}
              />
            ) : (
              <EditorSkeleton />
            )}
          </>
        )}
      </main>
      {dialog}
    </div>
  )
}
