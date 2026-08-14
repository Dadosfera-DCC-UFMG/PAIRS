// Step 1: create a new run, or resume one remembered from a previous visit
// (mirrors step1.py's _render_resume / _render_setup_form).

import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Circle,
  DatabaseZap,
  Eye,
  EyeOff,
  LogIn,
  RefreshCw,
} from 'lucide-react'
import { ApiError } from '../api/client'
import { useAgentConfigurations, useCreateRun, useResumeRun, useRun } from '../api/queries'
import { showToast } from '../components/Toast'
import { Button, Card, Field, FileField, Input, Select, Skeleton } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { STAGE_PATH } from '../state/stages'
import { clearStoredRunId, persistRunId, readStoredRunId } from '../state/runStorage'
import { clearRunCache } from '../state/clearRunCache'
import type { RunResponse } from '../api/types'

function goToRun(navigate: ReturnType<typeof useNavigate>, run: RunResponse) {
  persistRunId(run.id)
  navigate(`/r/${run.id}/${STAGE_PATH[run.stage]}`)
}

type ConnectionMode = 'url' | 'fields'

interface PostgresConnectionValues {
  host: string
  port: number
  database: string
  user: string
  password: string
}

function parsePostgresUrl(value: string): {
  values: PostgresConnectionValues | null
  error?: string
} {
  if (!value.trim()) return { values: null }

  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
      return { values: null, error: 'Use uma URL que comece com postgres:// ou postgresql://.' }
    }
    if (url.search || url.hash) {
      return {
        values: null,
        error: 'Parâmetros e fragmentos na URL ainda não são suportados.',
      }
    }

    const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    const user = decodeURIComponent(url.username)
    const password = decodeURIComponent(url.password)
    const port = url.port ? Number(url.port) : 5432

    if (!url.hostname || !database || !user || !password) {
      return {
        values: null,
        error: 'Inclua usuário, senha, host e nome do banco na URL.',
      }
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { values: null, error: 'A porta da URL deve estar entre 1 e 65535.' }
    }

    return {
      values: { host: url.hostname, port, database, user, password },
    }
  } catch {
    return { values: null, error: 'Informe uma URL PostgreSQL válida.' }
  }
}

function StepHeading({
  step,
  title,
  description,
  ready,
}: {
  step: number
  title: string
  description: string
  ready: boolean
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={
          ready
            ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]'
            : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--subtle)] text-sm font-semibold text-[var(--text-muted)]'
        }
        aria-label={ready ? `Etapa ${step} concluída` : `Etapa ${step}`}
      >
        {ready ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : step}
      </span>
      <div className="min-w-0">
        <h2 className="text-lg">{title}</h2>
        <p className="mt-1 max-w-xl text-sm leading-6 text-[var(--text-muted)]">{description}</p>
      </div>
    </div>
  )
}

function ResumeForm({ storedRunId, onLost }: { storedRunId: string; onLost: () => void }) {
  const navigate = useNavigate()
  const runQuery = useRun(storedRunId)
  const resumeRun = useResumeRun()
  const queryClient = useQueryClient()
  const [password, setPassword] = useState('')

  useEffect(() => {
    if (runQuery.error instanceof ApiError && runQuery.error.status === 404) {
      clearStoredRunId()
      clearRunCache(queryClient, storedRunId)
      showToast('A última sessão foi perdida. Uma nova sessão será iniciada.', 'error')
      onLost()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runQuery.error])

  function handleStartFresh() {
    // Walking away from this run for good; nothing cached about it should
    // outlive the decision.
    clearStoredRunId()
    clearRunCache(queryClient, storedRunId)
    onLost()
  }

  if (runQuery.isLoading) {
    return <Skeleton className="h-40 rounded-xl" />
  }

  if (runQuery.isError) {
    return (
      <Card role="alert" className="border-[var(--danger)]/30 bg-[var(--danger-soft)]">
        <p className="text-sm font-medium text-[var(--danger)]">
          Não foi possível recuperar a sessão anterior.
        </p>
        <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
          Verifique a conexão com o serviço e tente novamente, ou inicie uma nova sessão.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => runQuery.refetch()} loading={runQuery.isFetching}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Tentar novamente
          </Button>
          <Button size="sm" variant="ghost" onClick={handleStartFresh}>
            Configurar nova sessão
          </Button>
        </div>
      </Card>
    )
  }

  if (!runQuery.data) return null

  const run = runQuery.data

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!password) return
    try {
      const resumed = await resumeRun.mutateAsync({ runId: run.id, dbPassword: password })
      goToRun(navigate, resumed)
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Não foi possível retomar a sessão.', 'error')
    }
  }

  return (
    <Card>
      <p className="text-sm leading-6 text-[var(--text-muted)]">
        Sessão existente detectada no dataset{' '}
        <strong className="font-medium text-[var(--text)]">{run.dataset_id}</strong>{' '}
        <span className="font-mono text-xs">#{run.id.slice(0, 8)}</span>. Informe a senha do banco
        para retomá-la sem reenviar os arquivos.
      </p>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
        <Field
          label="Senha do banco"
          htmlFor="resume-password"
          hint="Usada somente para reabrir esta conexão; a senha não é persistida."
          className="flex-1"
        >
          <Input
            id="resume-password"
            type="password"
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button
          type="submit"
          variant="cta"
          disabled={!password || resumeRun.isPending}
          className="sm:mb-0"
        >
          <LogIn className="h-4 w-4" strokeWidth={2} aria-hidden />
          {resumeRun.isPending ? 'Retomando…' : 'Retomar'}
        </Button>
      </form>
      <Button variant="ghost" size="sm" onClick={handleStartFresh} className="mt-4 -ml-3">
        Configurar uma nova sessão em vez disso
      </Button>
    </Card>
  )
}

function CreateForm() {
  const navigate = useNavigate()
  const createRun = useCreateRun()
  const configurationsQuery = useAgentConfigurations()
  const [datasetId, setDatasetId] = useState('')
  const [ddl, setDdl] = useState('')
  const [ddlFileName, setDdlFileName] = useState<string | null>(null)
  const [documentation, setDocumentation] = useState('')
  const [docFileName, setDocFileName] = useState<string | null>(null)
  const [dbHost, setDbHost] = useState('')
  const [dbPort, setDbPort] = useState('5432')
  const [dbName, setDbName] = useState('')
  const [dbUser, setDbUser] = useState('')
  const [dbPassword, setDbPassword] = useState('')
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('url')
  const [connectionUrl, setConnectionUrl] = useState('')
  const [showConnectionUrl, setShowConnectionUrl] = useState(false)
  const configurations = configurationsQuery.data ?? []
  const defaultConfiguration = configurations.find((item) => item.is_default) ?? configurations[0]
  const [agentConfigurationId, setAgentConfigurationId] = useState('')
  const selectedConfigurationId = configurations.some((item) => item.id === agentConfigurationId)
    ? agentConfigurationId
    : defaultConfiguration?.id ?? ''
  const port = Number(dbPort)
  const parsedConnection = useMemo(() => parsePostgresUrl(connectionUrl), [connectionUrl])
  const filesReady = Boolean(datasetId.trim() && ddl && documentation)
  const configurationReady = Boolean(
    !configurationsQuery.isPending &&
      !configurationsQuery.isError &&
      selectedConfigurationId,
  )
  const fieldsConnection: PostgresConnectionValues | null =
    dbHost.trim() &&
    dbName.trim() &&
    dbUser.trim() &&
    dbPassword &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535
      ? {
          host: dbHost.trim(),
          port,
          database: dbName.trim(),
          user: dbUser.trim(),
          password: dbPassword,
        }
      : null
  const connection = connectionMode === 'url' ? parsedConnection.values : fieldsConnection
  const connectionReady = Boolean(connection)
  const readySteps = [filesReady, configurationReady, connectionReady]
  const readyCount = readySteps.filter(Boolean).length
  const canSubmit = filesReady && configurationReady && connectionReady

  async function handleDdlFile(file: File | undefined) {
    if (!file) return
    setDdl(await file.text())
    setDdlFileName(file.name)
  }

  async function handleDocFile(file: File | undefined) {
    if (!file) return
    setDocumentation(await file.text())
    setDocFileName(file.name)
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!canSubmit || !connection) return
    try {
      const run = await createRun.mutateAsync({
        dataset_id: datasetId.trim(),
        ddl,
        documentation,
        db_host: connection.host,
        db_port: connection.port,
        db_name: connection.database,
        db_user: connection.user,
        db_password: connection.password,
        label: datasetId.trim(),
        agent_configuration_id: selectedConfigurationId,
      })
      goToRun(navigate, run)
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Erro ao criar sessão.', 'error')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Card>
        <StepHeading
          step={1}
          title="Arquivos de contexto"
          description="Identifique o conjunto e envie as fontes que orientam a geração."
          ready={filesReady}
        />
        <div className="mt-5 flex flex-col gap-4">
          <Field
            label="Identificador do conjunto"
            htmlFor="dataset-id"
            hint="Nome curto e estável usado para reconhecer este benchmark."
          >
            <Input
              id="dataset-id"
              required
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              placeholder="Ex.: vendas_2026"
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FileField
              label="Estrutura SQL (DDL)"
              accept=".sql"
              required
              fileName={ddlFileName}
              onFile={handleDdlFile}
            />
            <FileField
              label="Documentação do banco"
              accept=".md,.txt"
              required
              fileName={docFileName}
              onFile={handleDocFile}
            />
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <StepHeading
            step={2}
            title="Configuração dos agentes"
            description="Escolha quais modelos executarão cada responsabilidade do pipeline."
            ready={configurationReady}
          />
          <Link
            to="/agent-configurations"
            className="shrink-0 text-sm text-[var(--color-brand-blue)] hover:underline"
          >
            Gerenciar
          </Link>
        </div>
        <div className="mt-5">
          {configurationsQuery.isPending ? (
            <div aria-label="Carregando configurações" className="space-y-2">
              <Skeleton className="h-4 w-36 max-w-full" />
              <Skeleton className="h-11 w-full rounded-md" />
            </div>
          ) : configurationsQuery.isError ? (
            <div role="alert" className="rounded-md bg-[var(--danger-soft)] p-4">
              <p className="text-sm font-medium text-[var(--danger)]">
                Não foi possível carregar as configurações.
              </p>
              <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
                Sem uma configuração publicada, a sessão não pode ser iniciada.
              </p>
              <Button
                className="mt-3"
                size="sm"
                onClick={() => configurationsQuery.refetch()}
                loading={configurationsQuery.isFetching}
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
                Tentar novamente
              </Button>
            </div>
          ) : configurations.length === 0 ? (
            <div role="status" className="rounded-md bg-[var(--subtle)] p-4">
              <p className="text-sm font-medium">Nenhuma configuração ativa encontrada.</p>
              <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
                Publique uma configuração de agentes antes de iniciar a sessão.
              </p>
              <Link
                to="/agent-configurations"
                className="mt-3 inline-flex text-sm font-medium text-[var(--color-brand-blue)] hover:underline"
              >
                Abrir configurações de agentes
              </Link>
            </div>
          ) : (
            <Field
              label="Configuração"
              htmlFor="agent-configuration"
              hint="Uma cópia da versão publicada será associada a esta sessão."
            >
              <Select
                id="agent-configuration"
                required
                value={selectedConfigurationId}
                onChange={(event) => setAgentConfigurationId(event.target.value)}
              >
                {configurations.map((configuration) => (
                  <option key={configuration.id} value={configuration.id}>
                    {configuration.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      </Card>

      <Card>
        <StepHeading
          step={3}
          title="Conexão PostgreSQL"
          description="PostgreSQL é o único banco suportado no momento. A conexão executa testes e validações do benchmark."
          ready={connectionReady}
        />
        <div className="mt-5">
          <div
            className="inline-flex w-full rounded-md border border-[var(--border)] bg-[var(--editor)] p-1 sm:w-auto"
            role="group"
            aria-label="Forma de conexão PostgreSQL"
          >
            <button
              type="button"
              aria-pressed={connectionMode === 'url'}
              onClick={() => setConnectionMode('url')}
              className={`min-h-9 flex-1 rounded-xs px-3 text-sm font-medium sm:flex-none ${
                connectionMode === 'url'
                  ? 'bg-[var(--panel)] text-[var(--text)] shadow-[0_1px_2px_rgb(0_0_0/0.12)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              URL PostgreSQL
            </button>
            <button
              type="button"
              aria-pressed={connectionMode === 'fields'}
              onClick={() => setConnectionMode('fields')}
              className={`min-h-9 flex-1 rounded-xs px-3 text-sm font-medium sm:flex-none ${
                connectionMode === 'fields'
                  ? 'bg-[var(--panel)] text-[var(--text)] shadow-[0_1px_2px_rgb(0_0_0/0.12)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Campos separados
            </button>
          </div>

          {connectionMode === 'url' ? (
            <div className="mt-4">
              <Field
                label="URL de conexão"
                htmlFor="db-url"
                hint={
                  parsedConnection.values
                    ? `${parsedConnection.values.user}@${parsedConnection.values.host}:${parsedConnection.values.port}/${parsedConnection.values.database}`
                    : 'Formato: postgresql://usuario:senha@host:5432/banco. A credencial não é persistida.'
                }
                error={connectionUrl ? parsedConnection.error : undefined}
                trailing={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowConnectionUrl((visible) => !visible)}
                    aria-label={showConnectionUrl ? 'Ocultar URL de conexão' : 'Mostrar URL de conexão'}
                  >
                    {showConnectionUrl ? (
                      <EyeOff className="h-4 w-4" aria-hidden />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden />
                    )}
                    {showConnectionUrl ? 'Ocultar' : 'Mostrar'}
                  </Button>
                }
              >
                <Input
                  id="db-url"
                  type={showConnectionUrl ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  spellCheck={false}
                  invalid={Boolean(connectionUrl && parsedConnection.error)}
                  value={connectionUrl}
                  placeholder="postgresql://usuario:senha@host:5432/banco"
                  onChange={(event) => setConnectionUrl(event.target.value)}
                />
              </Field>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Host" htmlFor="db-host">
                <Input id="db-host" required value={dbHost} onChange={(e) => setDbHost(e.target.value)} />
              </Field>
              <Field
                label="Porta"
                htmlFor="db-port"
                error={dbPort && (!Number.isInteger(port) || port < 1 || port > 65535) ? 'Use uma porta entre 1 e 65535.' : undefined}
              >
                <Input
                  id="db-port"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={65535}
                  step={1}
                  required
                  invalid={Boolean(dbPort) && (!Number.isInteger(port) || port < 1 || port > 65535)}
                  value={dbPort}
                  onChange={(e) => setDbPort(e.target.value)}
                />
              </Field>
              <Field label="Nome do banco" htmlFor="db-name">
                <Input id="db-name" required value={dbName} onChange={(e) => setDbName(e.target.value)} />
              </Field>
              <Field label="Usuário" htmlFor="db-user">
                <Input id="db-user" required value={dbUser} onChange={(e) => setDbUser(e.target.value)} />
              </Field>
              <Field
                label="Senha"
                htmlFor="db-password"
                hint="Usada apenas para abrir esta conexão. A senha não é persistida nem volta a ser exibida."
                className="sm:col-span-2"
              >
                <Input
                  id="db-password"
                  type="password"
                  required
                  value={dbPassword}
                  onChange={(e) => setDbPassword(e.target.value)}
                />
              </Field>
            </div>
          )}
        </div>
      </Card>

      <div
        role="status"
        aria-live="polite"
        className="flex flex-col gap-4 border-y border-[var(--border)] py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {canSubmit ? 'Tudo pronto para iniciar' : `${readyCount} de 3 etapas concluídas`}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--text-muted)]">
            {['Arquivos', 'Agentes', 'Conexão'].map((label, index) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                {readySteps[index] ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden />
                ) : (
                  <Circle className="h-3.5 w-3.5" aria-hidden />
                )}
                {label}
              </span>
            ))}
          </div>
        </div>
        <Button
          type="submit"
          variant="cta"
          size="md"
          disabled={!canSubmit || createRun.isPending}
          className="w-full sm:w-auto"
        >
          <DatabaseZap className="h-4 w-4" strokeWidth={2} aria-hidden />
          {createRun.isPending ? 'Conectando…' : 'Conectar e iniciar'}
        </Button>
      </div>
    </form>
  )
}

export function SetupPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [storedRunId, setStoredRunId] = useState(readStoredRunId())

  useEffect(() => {
    if (searchParams.get('lost') === '1') {
      showToast('A última sessão foi perdida. Uma nova sessão será iniciada.', 'error')
      searchParams.delete('lost')
      setSearchParams(searchParams, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex min-h-full flex-col">
      {/* Shared with the landing page: this screen is still an entry point, and
          without a bar it had no way back out. The brand eyebrow that used to
          open the page lives there now. */}
      <TopBar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 md:py-16">
        <h1 className="text-3xl md:text-4xl">Pipeline de Geração de Pares LN-SQL</h1>
        <p className="mt-3 mb-8 max-w-lg leading-6 text-[var(--text-muted)]">
          Prepare o contexto, escolha os agentes e conecte o banco para iniciar o benchmark de
          perguntas e consultas SQL.
        </p>
        {storedRunId ? (
          <ResumeForm storedRunId={storedRunId} onLost={() => setStoredRunId(null)} />
        ) : (
          <CreateForm />
        )}
      </main>
    </div>
  )
}
