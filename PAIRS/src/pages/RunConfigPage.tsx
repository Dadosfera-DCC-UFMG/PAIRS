// The "Configuração" stop on the pipeline rail. Stays inside the run shell
// (header, rail) instead of leaving to "/" — you're still in this browser
// tab, still connected, nothing else gets unmounted.

import { ArrowRight, Bot, ExternalLink, LogOut, RefreshCw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useRunOutletContext } from './RunLayout'
import { PIPELINE_STAGES, stageIndex } from '../state/stages'
import {
  useAgentConfigurations,
  useApplyRunAgentConfiguration,
  useRunAgentConfiguration,
} from '../api/queries'
import { Button, Card, Field, Select } from '../components/ui'
import { showToast } from '../components/Toast'
import { StepFooter } from '../components/StepFooter'
import { ApiError } from '../api/client'

export function RunConfigPage() {
  const { run, onDisconnect } = useRunOutletContext()
  const navigate = useNavigate()
  const stageLabel = PIPELINE_STAGES[stageIndex(run.stage)]?.label ?? run.stage
  const appliedQuery = useRunAgentConfiguration(run.id)
  const configurationsQuery = useAgentConfigurations()
  const applyConfiguration = useApplyRunAgentConfiguration(run.id)
  const [selectedId, setSelectedId] = useState('')
  const configurations = configurationsQuery.data ?? []
  const applied = appliedQuery.data
  // Falls back to what the session already uses, never to the first row in the
  // list: that made "Aplicar" light up for a configuration the user had not
  // chosen, one click away from switching the session's agents by accident.
  const effectiveSelectedId = selectedId || applied?.id || ''
  const selected = configurations.find((item) => item.id === effectiveSelectedId)

  async function handleApply() {
    if (!selected) return
    try {
      const result = await applyConfiguration.mutateAsync(selected.id)
      showToast(`${result.name} aplicada à sessão.`, 'success')
    } catch (error) {
      showToast(
        error instanceof ApiError ? error.message : 'Não foi possível aplicar a configuração.',
        'error',
      )
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl">Configuração da sessão</h1>
      <p className="mt-2 leading-6 text-[var(--text-muted)]">
        Esta sessão continua ativa neste navegador. Use a barra acima para ir e voltar entre as
        etapas já desbloqueadas sem perder nada.
      </p>

      <Card className="mt-6">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Dataset</dt>
            <dd className="mt-1 font-mono text-sm">{run.dataset_id}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">ID da sessão</dt>
            <dd className="mt-1 truncate font-mono text-sm">{run.id}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Etapa atual</dt>
            <dd className="mt-1 text-sm">{stageLabel}</dd>
          </div>
        </dl>
      </Card>

      <Card className="mt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[var(--text-muted)]" aria-hidden />
              <h2 className="text-sm font-semibold">Agentes do pipeline</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
              {applied ? `Em uso: ${applied.name}.` : 'Carregando a configuração aplicada…'}
            </p>
          </div>
          <Link
            to="/agent-configurations"
            className="inline-flex items-center gap-1.5 text-sm text-[var(--color-brand-blue)] hover:underline"
          >
            Gerenciar configurações
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Configuração" htmlFor="run-configuration" className="flex-1">
            <Select
              id="run-configuration"
              value={effectiveSelectedId}
              disabled={configurationsQuery.isLoading}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {/* An empty select otherwise shows the first row as if it were
                  the session's, before the applied one is even known. */}
              {(configurationsQuery.isLoading || !effectiveSelectedId) && (
                <option value="">
                  {configurationsQuery.isLoading ? 'Carregando…' : 'Selecione uma configuração'}
                </option>
              )}
              {configurations.map((configuration) => (
                <option key={configuration.id} value={configuration.id}>
                  {configuration.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="primary"
            onClick={handleApply}
            disabled={!selected || applyConfiguration.isPending || applied?.id === selected.id}
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            {applyConfiguration.isPending ? 'Aplicando…' : 'Aplicar à sessão'}
          </Button>
        </div>
        <p className="mt-3 text-xs leading-5 text-[var(--text-muted)]">
          A troca é bloqueada enquanto houver uma geração em execução. Editar a configuração
          escolhida afeta esta sessão imediatamente.
        </p>
      </Card>

      <Card className="mt-6">
        <h2 className="text-sm font-semibold">Trocar de schema ou banco</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
          O schema, a documentação e a conexão com o banco são definidos na criação da sessão e
          não podem ser editados depois. Para usar outro schema, encerre esta sessão e crie uma
          nova.
        </p>
        <Button variant="danger" onClick={onDisconnect} className="mt-4">
          <LogOut className="h-4 w-4" strokeWidth={2} />
          Encerrar sessão
        </Button>
      </Card>

      <StepFooter
        right={
          <Button variant="cta" onClick={() => navigate(`/r/${run.id}/sql-generation`)}>
            Continuar para geração
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        }
      />
    </div>
  )
}
