// Step 4: personas + persona-driven question generation (mirrors
// step4.py, extended). Personas can be added/removed at any time, even
// after questions already exist — adding or removing one saves to the API
// right away, no separate save button. "Gerar perguntas" (or "Gerar mais
// perguntas" once some exist) is always available too.

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ListChecks,
  Play,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useRunOutletContext } from './RunLayout'
import {
  usePersonas,
  usePreviewSql,
  useQuestions,
  useSavePersonas,
  useStartQuestionGeneration,
  useDeleteQuestion,
  useUpdateQuestion,
} from '../api/queries'
import { conflictingJobId, useJobRunner } from '../state/useJobRunner'
import { useUnsavedGuard } from '../state/useUnsavedGuard'
import {
  neighbourAfterRemoval,
  neighbourInDirection,
  nextToReview,
} from '../state/reviewNavigation'
import { useReviewShortcuts } from '../state/useReviewShortcuts'
import { JobFailure } from '../components/JobStatus'
import { PreviewTable } from '../components/PreviewTable'
import { SqlEditor } from '../components/SqlEditor'
import { StepFooter } from '../components/StepFooter'
import { StatusBadge } from '../components/StatusBadge'
import { showToast } from '../components/Toast'
import { Button, ErrorMessage, Field, Input, ListItem, Skeleton, Textarea, useConfirm } from '../components/ui'
import { describeError } from '../lib/describeError'
import { ApiError } from '../api/client'
import type { PersonaDTO, QuestionResponse } from '../api/types'

function PersonaManager({
  runId,
  personas,
  startExpanded,
  usageByRole,
}: {
  runId: string
  personas: PersonaDTO[]
  startExpanded: boolean
  /** How many existing questions were written for each persona role. */
  usageByRole: Record<string, number>
}) {
  const [expanded, setExpanded] = useState(startExpanded)
  const [role, setRole] = useState('')
  const [description, setDescription] = useState('')
  const savePersonas = useSavePersonas(runId)
  const { confirm, dialog } = useConfirm()

  async function addPersona() {
    // Trimmed, so a field holding only spaces can't create a blank persona.
    const trimmedRole = role.trim()
    const trimmedDescription = description.trim()
    if (!trimmedRole || !trimmedDescription) return
    try {
      await savePersonas.mutateAsync([
        ...personas,
        { role: trimmedRole, description: trimmedDescription },
      ])
      setRole('')
      setDescription('')
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Erro ao adicionar a persona.', 'error')
    }
  }

  async function removePersona(index: number) {
    const persona = personas[index]
    const used = usageByRole[persona.role] ?? 0

    // This used to fire on the click. Removing the last persona blocks
    // question generation entirely, and questions already written for a
    // persona keep naming it, so the consequences deserve a sentence.
    const notes: string[] = []
    if (used > 0) {
      notes.push(
        `${used} ${used === 1 ? 'pergunta já gerada continua atribuída' : 'perguntas já geradas continuam atribuídas'} a "${persona.role}".`,
      )
    }
    if (personas.length === 1) {
      notes.push('Sem nenhuma persona, não é possível gerar novas perguntas.')
    }

    const confirmed = await confirm({
      title: `Remover a persona "${persona.role}"?`,
      description: notes.join(' ') || 'Ela deixa de ser usada nas próximas gerações.',
      confirmLabel: 'Remover',
      destructive: true,
    })
    if (!confirmed) return

    try {
      await savePersonas.mutateAsync(personas.filter((_, i) => i !== index))
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Erro ao remover a persona.', 'error')
    }
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls="persona-manager-panel"
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span className="text-sm font-semibold">
          Personas <span className="font-normal text-[var(--text-muted)]">({personas.length})</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          strokeWidth={2}
          aria-hidden
        />
      </button>

      <div id="persona-manager-panel" className="disclosure" data-open={expanded}>
        <div className="disclosure-inner">
          <div className="border-t border-[var(--border)] p-5">
            {personas.length > 0 && (
              <div className="flex flex-col gap-2">
                {personas.map((persona, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-4 rounded-md border border-[var(--border)] bg-[var(--editor)] px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--subtle)] text-[var(--color-brand-blue)]">
                        <UserRound className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{persona.role}</p>
                        <p className="truncate text-sm text-[var(--text-muted)]">{persona.description}</p>
                      </div>
                    </div>
                    <Button variant="danger" size="sm" onClick={() => removePersona(i)} disabled={savePersonas.isPending}>
                      <Trash2 className="h-4 w-4" strokeWidth={2} />
                      Remover
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className={`rounded-md border border-dashed border-[var(--border)] bg-[var(--editor)] p-4 ${personas.length > 0 ? 'mt-3' : ''}`}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[3fr_7fr]">
                <Field label="Papel" htmlFor="persona-role">
                  <Input id="persona-role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Ex: médico" />
                </Field>
                <Field label="Descrição" htmlFor="persona-description">
                  <Input
                    id="persona-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ex: usa termos técnicos de medicina"
                  />
                </Field>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={addPersona}
                disabled={!role.trim() || !description.trim() || savePersonas.isPending}
                className="mt-3"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Adicionar persona
              </Button>
            </div>
          </div>
        </div>
      </div>
      {dialog}
    </div>
  )
}

export function QuestionsPage() {
  const { run } = useRunOutletContext()
  const navigate = useNavigate()
  const personasQuery = usePersonas(run.id)
  const questionsQuery = useQuestions(run.id)
  const updateQuestion = useUpdateQuestion(run.id)
  const deleteQuestion = useDeleteQuestion(run.id)
  const startQuestions = useStartQuestionGeneration(run.id)
  const previewSql = usePreviewSql(run.id)
  const queryClient = useQueryClient()
  const { confirm, dialog } = useConfirm()

  const [selectedId, setSelectedId] = useState<string | number | null>(null)
  const [questionDrafts, setQuestionDrafts] = useState<Record<string, string>>({})
  const [previewFor, setPreviewFor] = useState<string | number | null>(null)
  const [validatingQueue, setValidatingQueue] = useState(false)
  const detailRef = useRef<HTMLElement | null>(null)

  const personas = personasQuery.data ?? []
  const questions = questionsQuery.data ?? []
  const hasQuestions = questions.length > 0
  const selected = questions.find((q) => q.id === selectedId) ?? questions[0] ?? null
  const selectedError = describeError(selected?.status_reason)
  const selectedKey = selected ? String(selected.id) : ''
  const questionText = selected
    ? (questionDrafts[selectedKey] ?? selected.question)
    : ''
  const isQuestionDirty = Boolean(selected && questionText !== selected.question)
  // A rejected item can be validated again without being edited first:
  // rejection often comes from a transient failure (the LLM repair step, the
  // database being briefly unreachable), and hiding the button behind "change
  // something" left retrying impossible.
  const canValidateQuestion = Boolean(
    selected?.sql && (selected.status !== 'approved' || isQuestionDirty),
  )
  const approvedQuestionCount = questions.filter((question) => question.status === 'approved').length
  const pendingQuestionCount = questions.filter((question) => question.status === 'pending').length
  const rejectedQuestionCount = questions.filter((question) => question.status === 'rejected').length
  const isReviewComplete = hasQuestions && approvedQuestionCount === questions.length
  // Drafts across the whole list, not just the selected one — leaving the page
  // would drop every one of them.
  const dirtyQuestionCount = questions.filter((question) => {
    const draft = questionDrafts[String(question.id)]
    return draft !== undefined && draft !== question.question
  }).length
  const reviewQueue = questions.filter((question) => {
    const draft = questionDrafts[String(question.id)]
    const dirty = draft !== undefined && draft !== question.question
    return Boolean(question.sql) && (question.status !== 'approved' || dirty)
  })
  useUnsavedGuard(dirtyQuestionCount, confirm)

  const personaUsage = questions.reduce<Record<string, number>>((acc, question) => {
    if (question.persona) acc[question.persona] = (acc[question.persona] ?? 0) + 1
    return acc
  }, {})

  const jobRunner = useJobRunner(run.id, 'question_generation', {
    onSucceeded: (job) => {
      const result = job.result as { generated?: number } | null
      showToast(`${result?.generated ?? 0} perguntas geradas.`, 'success')
      queryClient.invalidateQueries({ queryKey: ['questions', run.id] })
      queryClient.invalidateQueries({ queryKey: ['export', run.id] })
    },
  })

  useEffect(() => {
    if (!selected) return
    setSelectedId(selected.id)
    setPreviewFor(null)
    previewSql.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  async function handleExecute() {
    if (!selected?.sql) return
    try {
      await previewSql.mutateAsync(selected.sql)
      setPreviewFor(selected.id)
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Não foi possível executar a consulta.', 'error')
    }
  }

  async function handleGenerate() {
    try {
      const job = await startQuestions.mutateAsync({ personas })
      jobRunner.track(job.id)
    } catch (err) {
      const running = conflictingJobId(err)
      if (running) {
        jobRunner.track(running)
        showToast('Uma geração já estava em andamento. Acompanhando ela.', 'success')
        return
      }
      showToast(err instanceof ApiError ? err.message : 'Erro ao gerar perguntas.', 'error')
    }
  }

  async function handleApproveQuestion() {
    if (!selected) return
    try {
      // Always send `sql` too (even unchanged) — the API only re-validates
      // a question when "sql" is part of the patch (see routers/questions.py),
      // so sending question-text-only never approves anything.
      const updated = await updateQuestion.mutateAsync({
        questionId: selected.id,
        payload: { question: questionText, ...(selected.sql ? { sql: selected.sql } : {}) },
      })
      setQuestionDrafts((current) => ({
        ...current,
        [String(updated.id)]: updated.question,
      }))
      showToast(
        updated.status === 'approved'
          ? 'Pergunta validada e aprovada.'
          : (updated.status_reason ?? 'A pergunta não passou na validação.'),
        updated.status === 'approved' ? 'success' : 'error',
      )
      // Approving moves on, the way SQL review already did. A rejected item
      // stays put: the user is about to fix it.
      if (updated.status === 'approved') {
        const next = nextToReview(questions, updated.id)
        if (next) setSelectedId(next.id)
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Não foi possível validar a pergunta.', 'error')
    }
  }

  async function handleValidateQueue() {
    if (reviewQueue.length === 0) return
    const confirmed = await confirm({
      title: 'Validar fila de perguntas?',
      description: `${reviewQueue.length} ${
        reviewQueue.length === 1 ? 'pergunta será validada' : 'perguntas serão validadas'
      } sequencialmente no PostgreSQL. Alterações locais também serão salvas.`,
      confirmLabel: 'Validar fila',
    })
    if (!confirmed) return

    setValidatingQueue(true)
    const updatedItems: QuestionResponse[] = []
    try {
      for (const question of reviewQueue) {
        const updated = await updateQuestion.mutateAsync({
          questionId: question.id,
          payload: {
            question: questionDrafts[String(question.id)] ?? question.question,
            sql: question.sql ?? '',
          },
        })
        updatedItems.push(updated)
        setQuestionDrafts((current) => ({
          ...current,
          [String(updated.id)]: updated.question,
        }))
      }

      const approved = updatedItems.filter((item) => item.status === 'approved').length
      const rejected = updatedItems.length - approved
      showToast(
        rejected > 0
          ? `${approved} ${approved === 1 ? 'aprovada' : 'aprovadas'}; ${rejected} ${
              rejected === 1 ? 'precisa' : 'precisam'
            } de correção.`
          : `${approved} ${approved === 1 ? 'pergunta aprovada' : 'perguntas aprovadas'}.`,
        rejected > 0 ? 'info' : 'success',
      )
      const firstRejected = updatedItems.find((item) => item.status === 'rejected')
      if (firstRejected) setSelectedId(firstRejected.id)
    } catch (error) {
      showToast(
        `${updatedItems.length} de ${reviewQueue.length} validadas. ${
          error instanceof ApiError ? error.message : 'A validação da fila foi interrompida.'
        }`,
        'error',
      )
    } finally {
      setValidatingQueue(false)
    }
  }

  async function handleDiscard() {
    if (!selected) return
    const confirmed = await confirm({
      title: 'Descartar esta pergunta?',
      description: 'A pergunta e sua SQL associada serão removidas da revisão. Essa ação não pode ser desfeita.',
      confirmLabel: 'Descartar',
      destructive: true,
    })
    if (!confirmed) return
    // Resolved before the delete, while the neighbour is still in the list.
    const neighbour = neighbourAfterRemoval(questions, selected.id)
    try {
      await deleteQuestion.mutateAsync(selected.id)
      setQuestionDrafts((current) => {
        const next = { ...current }
        delete next[String(selected.id)]
        return next
      })
      // Selecting the neighbour instead of resetting keeps the reader's place;
      // null would have snapped the selection back to the top of the list.
      setSelectedId(neighbour?.id ?? null)
      // The dialog would restore focus to the "Descartar" button it came from,
      // which no longer belongs to anything — focus lands on <body> and
      // keyboard users lose their place. Send it to the panel instead.
      requestAnimationFrame(() => detailRef.current?.focus())
      showToast('Pergunta descartada.')
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Erro ao descartar.', 'error')
    }
  }

  async function handleContinue() {
    if (dirtyQuestionCount > 0) {
      showToast(
        `${dirtyQuestionCount} ${
          dirtyQuestionCount === 1 ? 'alteração precisa' : 'alterações precisam'
        } ser validada antes de continuar.`,
        'error',
      )
      return
    }

    // Non-approved questions can move forward, but only after the curator
    // sees the exact composition and records that exception deliberately.
    if (!isReviewComplete) {
      const confirmed = await confirm({
        title: 'Continuar com exceções de revisão?',
        description: `${approvedQuestionCount} ${
          approvedQuestionCount === 1 ? 'aprovada' : 'aprovadas'
        }, ${pendingQuestionCount} ${
          pendingQuestionCount === 1 ? 'pendente' : 'pendentes'
        } e ${rejectedQuestionCount} ${
          rejectedQuestionCount === 1 ? 'rejeitada' : 'rejeitadas'
        }. As não aprovadas seguem para a etapa final como exceções explícitas; você pode voltar para revisá-las.`,
        confirmLabel: 'Continuar com exceções',
      })
      if (!confirmed) return
    }
    navigate(`/r/${run.id}/paraphrase`)
  }

  useReviewShortcuts({
    onMove: (direction) => {
      const next = neighbourInDirection(questions, selected?.id ?? null, direction)
      if (next) setSelectedId(next.id)
    },
    onPrimary: () => {
      if (canValidateQuestion) void handleApproveQuestion()
    },
    disabled: !hasQuestions || validatingQueue,
  })

  if (personasQuery.isLoading || questionsQuery.isLoading) {
    return (
      // Partial rather than replacing the page: the header and the persona
      // panel are already known, so swapping the whole screen for a block made
      // the layout jump the moment the questions landed.
      <div className="mx-auto max-w-[1440px]" aria-label="Carregando perguntas">
        <div className="mb-6 h-16 border-b border-[var(--border)]" />
        <Skeleton className="h-16 rounded-xl" />
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1440px]">
      <header className="mb-6 flex flex-col gap-2 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl">Personas e perguntas</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {personas.length} {personas.length === 1 ? 'persona' : 'personas'} ·{' '}
            {approvedQuestionCount} {approvedQuestionCount === 1 ? 'aprovada' : 'aprovadas'} ·{' '}
            {pendingQuestionCount} {pendingQuestionCount === 1 ? 'pendente' : 'pendentes'} ·{' '}
            {rejectedQuestionCount} {rejectedQuestionCount === 1 ? 'rejeitada' : 'rejeitadas'}
            {dirtyQuestionCount > 0
              ? ` · ${dirtyQuestionCount} ${dirtyQuestionCount === 1 ? 'alteração sem validar' : 'alterações sem validar'}`
              : ''}
          </p>
        </div>
        {hasQuestions && (
          <div className="flex flex-wrap items-center gap-2">
            {reviewQueue.length > 0 && (
              <Button
                variant="secondary"
                onClick={handleValidateQueue}
                disabled={validatingQueue || updateQuestion.isPending || jobRunner.isRunning}
              >
                <ListChecks className="h-4 w-4" aria-hidden />
                {validatingQueue ? 'Validando fila…' : 'Validar fila'}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={handleGenerate}
              disabled={
                personas.length === 0 ||
                jobRunner.isRunning ||
                jobRunner.isReconciling ||
                validatingQueue
              }
              title={jobRunner.isRunning ? 'Uma geração já está em execução nesta sessão' : undefined}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2} />
              {jobRunner.isRunning ? 'Gerando…' : 'Gerar mais perguntas'}
            </Button>
          </div>
        )}
      </header>

      {jobRunner.lastFailed && (
        <div className="mb-5">
          <JobFailure
            job={jobRunner.lastFailed}
            onRetry={handleGenerate}
            onDismiss={jobRunner.dismissFailure}
          />
        </div>
      )}

      <div className="mb-5">
        <PersonaManager
          runId={run.id}
          personas={personas}
          startExpanded={!hasQuestions}
          usageByRole={personaUsage}
        />
      </div>

      {!hasQuestions ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--text-muted)]">
          {personas.length === 0
            ? 'Adicione ao menos uma persona acima para gerar perguntas.'
            : 'Nenhuma pergunta gerada ainda. Use “Gerar perguntas” no rodapé quando estiver pronto.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <ol className="flex gap-2 overflow-x-auto pb-2 lg:max-h-[calc(100vh-220px)] lg:flex-col lg:gap-1 lg:overflow-x-visible lg:overflow-y-auto lg:pr-1">
              {questions.map((q) => {
                const isSelected = q.id === selected?.id
                const questionDraft = questionDrafts[String(q.id)]
                const isDirty = questionDraft !== undefined && questionDraft !== q.question
                return (
                  <li key={q.id} className="w-[280px] shrink-0 lg:w-auto">
                    <ListItem
                      selected={isSelected}
                      current="step"
                      onClick={() => setSelectedId(q.id)}
                    >
                      <span className="block truncate text-sm font-medium">
                        {questionDraft ?? q.question}
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-[var(--text-muted)]">
                          {q.persona ?? 'sem persona'}
                        </span>
                        <StatusBadge status={q.status} dirty={isDirty} />
                      </span>
                    </ListItem>
                  </li>
                )
              })}
            </ol>
          </aside>

          {selected && (
            <section
              ref={detailRef}
              tabIndex={-1}
              className="min-w-0 self-start rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6 focus:outline-none"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm text-[var(--text-muted)]">
                  {selected.persona ?? 'sem persona'}
                </span>
                <StatusBadge status={selected.status} dirty={isQuestionDirty} />
              </div>

              {selected.status === 'rejected' && selectedError && (
                <div className="mb-4 rounded-md border border-[var(--danger)]/20 bg-[var(--danger-soft)] px-4 py-3">
                  <ErrorMessage
                    title={selectedError.title}
                    description={selectedError.description}
                    full={selectedError.full}
                  />
                </div>
              )}

              <Field label="Pergunta" htmlFor="question-text">
                <Textarea
                  id="question-text"
                  value={questionText}
                  onChange={(event) =>
                    setQuestionDrafts((current) => ({
                      ...current,
                      [selectedKey]: event.target.value,
                    }))
                  }
                  rows={3}
                />
              </Field>

              <Field label="SQL" htmlFor="question-sql" className="mt-4">
                <SqlEditor id="question-sql" value={selected.sql ?? ''} readOnly minRows={4} maxRows={16} />
              </Field>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
                <Button variant="danger" onClick={handleDiscard} disabled={deleteQuestion.isPending}>
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Descartar
                </Button>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    variant="secondary"
                    onClick={handleExecute}
                    disabled={!selected.sql || previewSql.isPending}
                    className="w-full sm:w-auto"
                  >
                    <Play className="h-4 w-4" strokeWidth={2} />
                    {previewSql.isPending ? 'Executando…' : 'Executar consulta'}
                  </Button>
                  {canValidateQuestion && (
                    <Button variant="cta" onClick={handleApproveQuestion} disabled={updateQuestion.isPending || validatingQueue} className="w-full sm:w-auto">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                      {updateQuestion.isPending
                        ? 'Validando…'
                        : isQuestionDirty
                          ? 'Validar alterações'
                          : selected.status === 'rejected'
                            ? 'Validar novamente'
                            : 'Validar e aprovar'}
                    </Button>
                  )}
                </div>
              </div>
              {selected.status === 'rejected' && !isQuestionDirty && (
                <p className="mt-3 text-right text-xs text-[var(--text-muted)]">
                  Você pode editar a pergunta ou tentar validar de novo.
                </p>
              )}

              {previewSql.data && previewFor === selected.id && (
                <div className="mt-5 -mx-6 -mb-6 overflow-hidden rounded-b-[14px] border-t border-[var(--border)]">
                  <PreviewTable data={previewSql.data} />
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <StepFooter
        left={
          <Button variant="ghost" onClick={() => navigate(`/r/${run.id}/sql-review`)}>
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            Voltar
          </Button>
        }
        right={
          hasQuestions ? (
            <Button
              variant="cta"
              onClick={handleContinue}
              disabled={
                approvedQuestionCount === 0 || dirtyQuestionCount > 0 || validatingQueue
              }
              title={
                approvedQuestionCount === 0
                  ? 'Aprove ao menos uma pergunta antes de continuar'
                  : dirtyQuestionCount > 0
                    ? `Valide ${dirtyQuestionCount} ${dirtyQuestionCount === 1 ? 'alteração' : 'alterações'} antes de continuar`
                    : undefined
              }
            >
              Continuar
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Button>
          ) : (
            <Button
              variant="cta"
              onClick={handleGenerate}
              disabled={
                personas.length === 0 || jobRunner.isRunning || jobRunner.isReconciling
              }
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              {jobRunner.isRunning ? 'Gerando…' : 'Gerar perguntas'}
            </Button>
          )
        }
      />

      {dialog}
    </div>
  )
}
