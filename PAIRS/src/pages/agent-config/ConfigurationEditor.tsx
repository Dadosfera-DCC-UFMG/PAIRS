import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, RotateCcw, Save, TriangleAlert } from 'lucide-react'
import { api, ApiError } from '../../api/client'
import { useAgentCatalog, useUpdateAgentConfiguration } from '../../api/queries'
import { showToast } from '../../components/Toast'
import { Badge, Button, Card, Skeleton, useConfirm } from '../../components/ui'
import type { AgentConfiguration, AgentValidationResult } from '../../api/types'
import { ConfigurationActions } from './ConfigurationActions'
import { RoleCard } from './RoleCard'
import { profileForRole, useConfigurationDraft } from './useConfigurationDraft'
import { indexValidation } from './validationIndex'

interface ConfigurationEditorProps {
  detail: AgentConfiguration
  onDirtyChange: (dirty: boolean) => void
  onArchived: () => void
}

export function ConfigurationEditor({
  detail,
  onDirtyChange,
  onArchived,
}: ConfigurationEditorProps) {
  const catalogQuery = useAgentCatalog()
  const save = useUpdateAgentConfiguration()
  const { confirm, dialog } = useConfirm()

  const [validation, setValidation] = useState<AgentValidationResult | null>(null)
  const [validating, setValidating] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  // Any edit invalidates the last validation result: it describes content the
  // user has already moved on from.
  const dropValidation = useCallback(() => setValidation(null), [])
  const { draft, dirty, reset, updateProfile, updateAgent, moveFallback } = useConfigurationDraft(
    detail,
    dropValidation,
  )

  useEffect(() => {
    setValidation(null)
  }, [detail.id, detail.updated_at])

  useEffect(() => {
    onDirtyChange(dirty)
    const guard = (event: BeforeUnloadEvent) => {
      if (!dirty) return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty, onDirtyChange])

  const catalog = catalogQuery.data

  const visibleRoles = useMemo(
    () => catalog?.roles.filter((role) => draft.routing.static_assignments[role.id]) ?? [],
    [catalog, draft.routing.static_assignments],
  )

  // Only paths that map onto a control the editor actually renders count as
  // anchored; everything else falls through to the summary banner.
  const knownPaths = useMemo(() => {
    const paths = new Set<string>()
    for (const profileName of Object.keys(draft.model_profiles)) {
      paths.add(`model_profiles.${profileName}`)
      for (const field of [
        'provider',
        'model',
        'credential_ref',
        'temperature',
        'timeout_seconds',
        'base_url',
        'max_output_tokens',
      ]) {
        paths.add(`model_profiles.${profileName}.${field}`)
      }
    }
    return paths
  }, [draft.model_profiles])

  const index = useMemo(() => indexValidation(validation, knownPaths), [validation, knownPaths])

  // A role with a problem is opened automatically — an issue hidden inside a
  // collapsed card is an issue the user will not find.
  useEffect(() => {
    if (index.all.length === 0) return
    setExpanded((current) => {
      const next = { ...current }
      for (const role of visibleRoles) {
        const { agent } = profileForRole(draft, role.id)
        const prefix = `model_profiles.${agent.model_profile}`
        const hit = index.all.some((issue) => issue.path.startsWith(prefix))
        if (hit) next[role.id] = true
      }
      return next
    })
    // `draft` is intentionally not a dependency: this should run when a new
    // validation result arrives, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, visibleRoles])

  async function validate() {
    setValidating(true)
    try {
      const result = await api.validateAgentConfiguration(detail.id, draft)
      setValidation(result)
      if (result.valid) showToast('Configuração válida.', 'success')
      return result
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível validar.', 'error')
      return null
    } finally {
      setValidating(false)
    }
  }

  async function handleSave() {
    const result = await validate()
    if (!result?.valid) return
    try {
      await save.mutateAsync({
        configurationId: detail.id,
        content: result.content ?? draft,
      })
      showToast('Configuração salva.', 'success')
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : 'Não foi possível salvar.', 'error')
    }
  }

  async function handleDiscard() {
    const ok = await confirm({
      title: 'Descartar alterações?',
      description: 'O rascunho volta ao conteúdo salvo da configuração.',
      confirmLabel: 'Descartar',
      destructive: true,
    })
    if (ok) reset()
  }

  if (catalogQuery.isError) {
    return (
      <Card padding="md" className="border-[var(--danger)]/30 bg-[var(--danger-soft)]">
        <p className="text-sm font-medium">Não foi possível carregar o catálogo de providers.</p>
        <Button className="mt-3" size="sm" onClick={() => catalogQuery.refetch()}>
          Tentar novamente
        </Button>
      </Card>
    )
  }

  if (!catalog) return <EditorSkeleton />

  const busy = save.isPending || validating

  return (
    <section className="min-w-0 pb-4">
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl">{detail.name}</h1>
            {detail.is_default && <Badge tone="info">Padrão</Badge>}
            {dirty && <Badge tone="warning">Não salvo</Badge>}
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            {detail.description ||
              'Configure os modelos usados em cada responsabilidade do pipeline.'}
          </p>
        </div>
        <div className="flex shrink-0 items-start">
          <ConfigurationActions detail={detail} onArchived={onArchived} />
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {visibleRoles.map((role) => (
          <RoleCard
            key={role.id}
            role={role}
            content={draft}
            catalog={catalog}
            validation={index}
            open={expanded[role.id] ?? false}
            onOpenChange={(open) => setExpanded((current) => ({ ...current, [role.id]: open }))}
            onProfileChange={(patch) => updateProfile(role.id, patch)}
            onAgentChange={(patch) => updateAgent(role.id, patch)}
            onMoveFallback={(fallbackIndex, delta) => moveFallback(role.id, fallbackIndex, delta)}
          />
        ))}
      </div>

      {validation && (
        <Card
          padding="md"
          role="status"
          className={
            validation.valid
              ? 'mt-6 border-[var(--success)]/30 bg-[var(--success-soft)]'
              : 'mt-6 border-[var(--danger)]/30 bg-[var(--danger-soft)]'
          }
        >
          <p className="flex items-center gap-2 text-sm font-medium">
            {validation.valid ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--success)]" aria-hidden />
            ) : (
              <TriangleAlert className="h-4 w-4 text-[var(--danger)]" aria-hidden />
            )}
            {validation.valid
              ? 'Configuração válida'
              : 'Revise os problemas antes de salvar'}
          </p>
          {index.byPath.size > 0 && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Os problemas em campos específicos estão marcados nas responsabilidades acima.
            </p>
          )}
          {index.unanchored.map((issue) => (
            <p key={`${issue.code}-${issue.path}`} className="mt-1 text-sm text-[var(--text-muted)]">
              {issue.message}
            </p>
          ))}
        </Card>
      )}

      {/* The action bar only appears once there is something to save, and
          sticks to the bottom so it stays reachable in a long role list. */}
      {dirty && (
        <div className="sticky bottom-0 z-10 mt-6 motion-safe:animate-fade-in">
          <Card
            padding="md"
            className="bg-[var(--panel)]/85 shadow-[0_-2px_16px_rgba(0,0,0,0.08)] backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="min-w-0 text-sm text-[var(--text-muted)]">
                Alterações não salvas. Sessões que usam esta configuração passam a
                usá-la assim que você salvar.
              </p>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0">
                <Button variant="ghost" onClick={handleDiscard} disabled={busy}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  Descartar
                </Button>
                <Button variant="ghost" onClick={validate} loading={validating} disabled={save.isPending}>
                  Validar sem salvar
                </Button>
                <Button
                  variant="cta"
                  onClick={handleSave}
                  loading={save.isPending}
                  disabled={validating}
                  className="ml-auto"
                >
                  <Save className="h-4 w-4" aria-hidden />
                  Salvar
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
      {dialog}
    </section>
  )
}

export function EditorSkeleton() {
  return (
    <section className="min-w-0" aria-label="Carregando editor de configuração">
      <div className="border-b border-[var(--border)] pb-6">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <div className="mt-6 space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-[76px] w-full rounded-xl" />
        ))}
      </div>
    </section>
  )
}
