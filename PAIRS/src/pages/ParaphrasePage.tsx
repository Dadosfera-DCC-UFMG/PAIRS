// Step 5: paraphrase generation, final entry editing, and export (mirrors
// step5.py).

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronLeft,
  CornerDownRight,
  CornerUpLeft,
  Download,
  ListChecks,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useRunOutletContext } from './RunLayout'
import {
  useDeleteQuestion,
  useExportBenchmark,
  usePreviewSql,
  useQuestions,
  useStartParaphraseGeneration,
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
import { StepFooter } from '../components/StepFooter'
import { StatusBadge } from '../components/StatusBadge'
import { PreviewTable } from '../components/PreviewTable'
import { RestartPipelineDialog } from '../components/RestartPipelineDialog'
import { SqlEditor } from '../components/SqlEditor'
import { showToast } from '../components/Toast'
import {
  Button,
  Card,
  Checkbox,
  Field,
  ListItem,
  NumberStepper,
  Skeleton,
  Textarea,
  useConfirm,
} from '../components/ui'
import { ApiError, api } from '../api/client'
import { clearStoredRunId } from '../state/runStorage'
import { clearRunCache } from '../state/clearRunCache'
import type { QuestionResponse } from '../api/types'

// Bounded because the field feeds a job: a cleared native number input reads
// back as 0, which the API happily accepts and turns into a no-op run, and
// there is no sane reason to ask for dozens of restatements of one question.
const MIN_PARAPHRASES = 1
const MAX_PARAPHRASES = 10

interface EntryDraft {
  question: string
  sql: string
}

function EntryRow({
  entry,
  isSelected,
  draft,
  onSelect,
  compact = false,
}: {
  entry: QuestionResponse
  isSelected: boolean
  draft: EntryDraft | undefined
  onSelect: () => void
  compact?: boolean
}) {
  const isDirty = Boolean(
    draft && (draft.question !== entry.question || draft.sql !== (entry.sql ?? '')),
  )
  return (
    <ListItem
      selected={isSelected}
      current="step"
      align="start"
      onClick={onSelect}
      leading={
        compact ? (
          <CornerDownRight className="mt-0.5 h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        ) : undefined
      }
    >
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-medium ${compact ? 'text-[13px] text-[var(--text-muted)]' : 'text-sm'}`}>
          {draft?.question ?? entry.question}
        </span>
        <span className="mt-1 flex items-center justify-end">
          <StatusBadge status={entry.status} dirty={isDirty} />
        </span>
      </span>
    </ListItem>
  )
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function ParaphrasePage() {
  const { run } = useRunOutletContext()
  const navigate = useNavigate()
  const questionsQuery = useQuestions(run.id)
  const updateQuestion = useUpdateQuestion(run.id)
  const deleteQuestion = useDeleteQuestion(run.id)
  const previewSql = usePreviewSql(run.id)
  const startParaphrase = useStartParaphraseGeneration(run.id)
  const [numParaphrases, setNumParaphrases] = useState(3)
  const [includeRejected, setIncludeRejected] = useState(false)
  const [validatingQueue, setValidatingQueue] = useState(false)
  const exportQuery = useExportBenchmark(run.id, includeRejected)
  const { confirm, dialog } = useConfirm()
  const [restartOpen, setRestartOpen] = useState(false)

  const queryClient = useQueryClient()
  const jobRunner = useJobRunner(run.id, 'paraphrase_generation', {
    onSucceeded: (job) => {
      const result = job.result as { generated?: number } | null
      showToast(`${result?.generated ?? 0} paráfrases geradas.`, 'success')
      queryClient.invalidateQueries({ queryKey: ['questions', run.id] })
      // The export is derived from the questions, so it is stale now too.
      queryClient.invalidateQueries({ queryKey: ['export', run.id] })
    },
  })

  const questions = questionsQuery.data ?? []
  const originals = questions.filter((q) => q.parent_id === null).length
  const paraphrases = questions.length - originals
  const approvedCount = questions.filter((q) => q.status === 'approved').length
  const pendingCount = questions.filter((q) => q.status === 'pending').length
  const rejectedCount = questions.filter((q) => q.status === 'rejected').length
  const allApproved = questions.length > 0 && questions.every((q) => q.status === 'approved')
  const originalQuestions = questions.filter((question) => question.parent_id === null)
  const canGenerateParaphrases =
    originalQuestions.length > 0 &&
    originalQuestions.every((question) => question.status === 'approved')

  // Group paraphrases under their original question so the sidebar reads as
  // a tree instead of a flat list with no indication of which question a
  // paraphrase came from. Any paraphrase whose parent isn't in the current
  // page (shouldn't normally happen) falls back to its own top-level group.
  const questionById = new Map(questions.map((q) => [q.id, q]))
  const groups = originalQuestions.map((original) => ({
    original,
    paraphrases: questions.filter((q) => q.parent_id === original.id),
  }))
  const orphanParaphrases = questions.filter(
    (q) => q.parent_id !== null && !questionById.has(q.parent_id),
  )

  const [selectedId, setSelectedId] = useState<string | number | null>(null)
  const selected = questions.find((q) => q.id === selectedId) ?? questions[0] ?? null
  const [entryDrafts, setEntryDrafts] = useState<Record<string, EntryDraft>>({})
  const detailRef = useRef<HTMLElement | null>(null)
  const selectedKey = selected ? String(selected.id) : ''
  const selectedDraft = selected ? entryDrafts[selectedKey] : undefined
  const questionText = selectedDraft?.question ?? selected?.question ?? ''
  const sqlText = selectedDraft?.sql ?? selected?.sql ?? ''
  const isEntryDirty = Boolean(
    selected &&
      (questionText !== selected.question || sqlText !== (selected.sql ?? '')),
  )
  // Rejected entries stay revalidatable without an edit — see QuestionsPage.
  const canValidateEntry = Boolean(
    selected && sqlText.trim() && (selected.status !== 'approved' || isEntryDirty),
  )
  // Every draft, not just the selected entry's — leaving the page drops them all.
  const dirtyEntryCount = questions.filter((question) => {
    const draft = entryDrafts[String(question.id)]
    return (
      draft !== undefined &&
      (draft.question !== question.question || draft.sql !== (question.sql ?? ''))
    )
  }).length
  const reviewQueue = questions.filter((question) => {
    const draft = entryDrafts[String(question.id)]
    const dirty = Boolean(
      draft && (draft.question !== question.question || draft.sql !== (question.sql ?? '')),
    )
    return Boolean((draft?.sql ?? question.sql)?.trim()) && (question.status !== 'approved' || dirty)
  })
  useUnsavedGuard(dirtyEntryCount, confirm)
  const selectedParent = selected?.parent_id ? (questionById.get(selected.parent_id) ?? null) : null
  const selectedChildrenCount = selected
    ? questions.filter((q) => q.parent_id === selected.id).length
    : 0

  function updateEntryDraft(field: keyof EntryDraft, value: string) {
    if (!selected) return
    setEntryDrafts((current) => ({
      ...current,
      [selectedKey]: {
        question: field === 'question' ? value : questionText,
        sql: field === 'sql' ? value : sqlText,
      },
    }))
    previewSql.reset()
  }

  useEffect(() => {
    if (!selected) return
    setSelectedId(selected.id)
    previewSql.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  async function handleStartParaphrase() {
    if (!Number.isFinite(numParaphrases) || numParaphrases < MIN_PARAPHRASES) {
      showToast(`Informe ao menos ${MIN_PARAPHRASES} paráfrase por pergunta.`, 'error')
      return
    }
    try {
      const job = await startParaphrase.mutateAsync({ num_paraphrases: numParaphrases })
      jobRunner.track(job.id)
    } catch (err) {
      const running = conflictingJobId(err)
      if (running) {
        jobRunner.track(running)
        showToast('Uma geração já estava em andamento. Acompanhando ela.', 'success')
        return
      }
      showToast(err instanceof ApiError ? err.message : 'Erro ao gerar paráfrases.', 'error')
    }
  }

  async function handleApprove() {
    if (!selected) return null
    try {
      const updated = await updateQuestion.mutateAsync({
        questionId: selected.id,
        payload: { question: questionText, sql: sqlText },
      })
      setEntryDrafts((current) => ({
        ...current,
        [String(updated.id)]: {
          question: updated.question,
          sql: updated.sql ?? '',
        },
      }))
      showToast(
        updated.status === 'approved'
          ? 'Entrada validada e aprovada.'
          : (updated.status_reason ?? 'A entrada não passou na validação.'),
        updated.status === 'approved' ? 'success' : 'error',
      )
      // Move along the queue after an approval, like the other review steps.
      if (updated.status === 'approved') {
        const next = nextToReview(questions, updated.id)
        if (next) setSelectedId(next.id)
      }
      return updated
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Não foi possível validar a entrada.', 'error')
      return null
    }
  }

  async function handleValidateQueue() {
    if (reviewQueue.length === 0) return
    const confirmed = await confirm({
      title: 'Validar fila de entradas?',
      description: `${reviewQueue.length} ${
        reviewQueue.length === 1 ? 'entrada será validada' : 'entradas serão validadas'
      } sequencialmente no PostgreSQL. Alterações locais também serão salvas.`,
      confirmLabel: 'Validar fila',
    })
    if (!confirmed) return

    setValidatingQueue(true)
    const updatedItems: QuestionResponse[] = []
    try {
      for (const entry of reviewQueue) {
        const draft = entryDrafts[String(entry.id)]
        const updated = await updateQuestion.mutateAsync({
          questionId: entry.id,
          payload: {
            question: draft?.question ?? entry.question,
            sql: draft?.sql ?? entry.sql ?? '',
          },
        })
        updatedItems.push(updated)
        setEntryDrafts((current) => ({
          ...current,
          [String(updated.id)]: {
            question: updated.question,
            sql: updated.sql ?? '',
          },
        }))
      }

      const approved = updatedItems.filter((item) => item.status === 'approved').length
      const rejected = updatedItems.length - approved
      showToast(
        rejected > 0
          ? `${approved} ${approved === 1 ? 'aprovada' : 'aprovadas'}; ${rejected} ${
              rejected === 1 ? 'precisa' : 'precisam'
            } de correção.`
          : `${approved} ${approved === 1 ? 'entrada aprovada' : 'entradas aprovadas'}.`,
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

  async function handleExecute() {
    if (!sqlText.trim()) {
      showToast('Escreva uma consulta SQL antes de testar.', 'error')
      return
    }
    try {
      await previewSql.mutateAsync(sqlText)
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Não foi possível testar a consulta.', 'error')
    }
  }

  async function handleDiscard() {
    if (!selected) return
    const confirmed = await confirm({
      title: 'Descartar esta entrada?',
      description: 'A pergunta (ou paráfrase) será removida do benchmark. Essa ação não pode ser desfeita.',
      confirmLabel: 'Descartar',
      destructive: true,
    })
    if (!confirmed) return
    // Resolved while the neighbour is still in the list.
    const neighbour = neighbourAfterRemoval(questions, selected.id)
    try {
      await deleteQuestion.mutateAsync(selected.id)
      setEntryDrafts((current) => {
        const next = { ...current }
        delete next[String(selected.id)]
        return next
      })
      setSelectedId(neighbour?.id ?? null)
      // Otherwise focus falls to <body>: the dialog restores it to the
      // discard button, which has just been unmounted.
      requestAnimationFrame(() => detailRef.current?.focus())
      showToast('Entrada descartada.')
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Erro ao descartar.', 'error')
    }
  }

  async function handleDownload() {
    if (dirtyEntryCount > 0) {
      showToast(
        `${dirtyEntryCount} ${
          dirtyEntryCount === 1 ? 'alteração precisa' : 'alterações precisam'
        } ser validada antes de baixar o arquivo.`,
        'error',
      )
      return
    }

    // Always re-read before both the final decision and the file write. The
    // cached payload can predate a validation performed on this page.
    const { data, error } = await exportQuery.refetch()
    if (error || !data) {
      showToast(
        error instanceof ApiError ? error.message : 'Não foi possível gerar o arquivo.',
        'error',
      )
      return
    }
    if (data.length === 0) {
      showToast('Nenhuma entrada está disponível para exportação.', 'error')
      return
    }

    if (pendingCount > 0) {
      const confirmed = await confirm({
        title: 'Confirmar exceções de revisão?',
        description: `O arquivo terá ${data.length} ${
          data.length === 1 ? 'entrada' : 'entradas'
        }: ${approvedCount} ${approvedCount === 1 ? 'aprovada' : 'aprovadas'}, ${pendingCount} ${
          pendingCount === 1 ? 'pendente' : 'pendentes'
        } e ${rejectedCount} ${
          rejectedCount === 1 ? 'rejeitada' : 'rejeitadas'
        } ${includeRejected ? 'incluída' : 'excluída'}${rejectedCount === 1 ? '' : 's'}. Confirme para baixar com as pendências como exceções explícitas.`,
        confirmLabel: 'Baixar com exceções',
      })
      if (!confirmed) return
    }

    downloadJson(`${run.dataset_id}_benchmark.json`, data)
    showToast('Benchmark exportado.', 'success')
  }

  function handleRestartIncremental() {
    setRestartOpen(false)
    navigate(`/r/${run.id}/sql-generation`)
  }

  async function handleRestartFresh() {
    // The dialog explains the choice, but choosing it is still one click away
    // from ending the session and leaving this benchmark behind, so the
    // irreversible half gets its own confirmation.
    const confirmed = await confirm({
      title: 'Encerrar esta sessão e começar do zero?',
      description:
        'A conexão é fechada e você volta para o início com um dataset novo. Nada do que foi gerado aqui é reaproveitado. Baixe o benchmark antes, se ainda não baixou.',
      confirmLabel: 'Começar do zero',
      destructive: true,
    })
    if (!confirmed) return

    setRestartOpen(false)
    try {
      await api.disconnectRun(run.id)
    } finally {
      clearStoredRunId()
      clearRunCache(queryClient, run.id)
      navigate('/app')
    }
  }

  useReviewShortcuts({
    onMove: (direction) => {
      const next = neighbourInDirection(questions, selected?.id ?? null, direction)
      if (next) setSelectedId(next.id)
    },
    onPrimary: () => {
      if (canValidateEntry) void handleApprove()
    },
    disabled: questions.length === 0 || validatingQueue,
  })

  if (questionsQuery.isLoading) {
    // Without this the page rendered "0 originais / 0 paráfrases / 0 entradas
    // prontas para exportação" from the empty fallback, which reads as a
    // finished answer rather than a pending one, and then jumped.
    return (
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8" aria-label="Carregando entradas">
        <div className="grid grid-cols-3 gap-4 sm:max-w-md">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="h-24 rounded-xl" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-8">
      <header className="flex flex-col gap-3 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl">Paráfrases e exportação</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {originals} {originals === 1 ? 'original' : 'originais'} · {paraphrases}{' '}
            {paraphrases === 1 ? 'paráfrase' : 'paráfrases'} · {approvedCount}{' '}
            {approvedCount === 1 ? 'aprovada' : 'aprovadas'} · {pendingCount}{' '}
            {pendingCount === 1 ? 'pendente' : 'pendentes'} · {rejectedCount}{' '}
            {rejectedCount === 1 ? 'rejeitada' : 'rejeitadas'}
          </p>
        </div>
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
          {allApproved && (
            <Button variant="ghost" onClick={() => setRestartOpen(true)}>
              <RotateCcw className="h-4 w-4" strokeWidth={2} />
              Reiniciar pipeline
            </Button>
          )}
        </div>
      </header>

      <Card padding="md">
        <h2 className="text-sm font-semibold">Gerar paráfrases</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="Paráfrases por pergunta" htmlFor="num-paraphrases" className="min-w-[14rem] flex-1 sm:max-w-xs">
            <NumberStepper
              id="num-paraphrases"
              min={MIN_PARAPHRASES}
              max={MAX_PARAPHRASES}
              value={numParaphrases}
              disabled={jobRunner.isRunning}
              onValueChange={setNumParaphrases}
            />
          </Field>
          <Button
            variant="secondary"
            onClick={handleStartParaphrase}
            disabled={!canGenerateParaphrases || jobRunner.isRunning || jobRunner.isReconciling || validatingQueue}
            title={canGenerateParaphrases ? undefined : 'Conclua a revisão das perguntas originais primeiro'}
          >
            <Sparkles className="h-4 w-4" strokeWidth={2} />
            {jobRunner.isRunning ? 'Gerando…' : 'Gerar paráfrases'}
          </Button>
        </div>
        {jobRunner.lastFailed && (
          <div className="mt-4">
            <JobFailure
              job={jobRunner.lastFailed}
              onRetry={handleStartParaphrase}
              onDismiss={jobRunner.dismissFailure}
            />
          </div>
        )}
      </Card>

      {questions.length === 0 && (
        // Deleting the last entry used to leave nothing on screen but two
        // disabled buttons, with no way to understand what to do next.
        <Card padding="lg" className="text-center">
          <p className="text-sm text-[var(--text-muted)]">
            Não há entradas nesta sessão. Volte à etapa de perguntas para gerar ou revisar as
            perguntas originais antes de criar paráfrases.
          </p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate(`/r/${run.id}/questions`)}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            Voltar para perguntas
          </Button>
        </Card>
      )}

      {questions.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="flex gap-3 overflow-x-auto pb-2 lg:max-h-[calc(100vh-220px)] lg:flex-col lg:gap-3 lg:overflow-x-visible lg:overflow-y-auto lg:pr-1">
              {groups.map(({ original, paraphrases: children }) => (
                <div key={original.id} className="w-[280px] shrink-0 lg:w-auto">
                  <EntryRow
                    entry={original}
                    isSelected={original.id === selected?.id}
                    draft={entryDrafts[String(original.id)]}
                    onSelect={() => setSelectedId(original.id)}
                  />
                  {children.length > 0 && (
                    <ul className="mt-1 ml-3 flex flex-col gap-1 border-l border-[var(--border)] pl-3">
                      {children.map((child) => (
                        <li key={child.id}>
                          <EntryRow
                            entry={child}
                            isSelected={child.id === selected?.id}
                            draft={entryDrafts[String(child.id)]}
                            onSelect={() => setSelectedId(child.id)}
                            compact
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {orphanParaphrases.map((q) => (
                <div key={q.id} className="w-[280px] shrink-0 lg:w-auto">
                  <EntryRow
                    entry={q}
                    isSelected={q.id === selected?.id}
                    draft={entryDrafts[String(q.id)]}
                    onSelect={() => setSelectedId(q.id)}
                  />
                </div>
              ))}
            </div>
          </aside>

          {selected && (
            <section
              ref={detailRef}
              tabIndex={-1}
              className="min-w-0 self-start rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6 focus:outline-none"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                {selectedParent ? (
                  <button
                    type="button"
                    onClick={() => setSelectedId(selectedParent.id)}
                    className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--border)] hover:text-[var(--text)]"
                    title="Ir para a pergunta original"
                  >
                    <CornerUpLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
                    <span className="truncate">Paráfrase de: {selectedParent.question}</span>
                  </button>
                ) : (
                  <span className="text-sm text-[var(--text-muted)]">
                    Pergunta original
                    {selectedChildrenCount > 0
                      ? ` · ${selectedChildrenCount} ${selectedChildrenCount === 1 ? 'paráfrase' : 'paráfrases'}`
                      : ''}
                  </span>
                )}
                <StatusBadge status={selected.status} dirty={isEntryDirty} />
              </div>

              <Field label="Pergunta" htmlFor="paraphrase-question">
                <Textarea
                  id="paraphrase-question"
                  value={questionText}
                  onChange={(event) => updateEntryDraft('question', event.target.value)}
                  rows={3}
                />
              </Field>
              <Field label="SQL" htmlFor="paraphrase-sql" className="mt-4">
                <SqlEditor
                  id="paraphrase-sql"
                  value={sqlText}
                  onChange={(value) => updateEntryDraft('sql', value)}
                  onValidateShortcut={() => {
                    if (canValidateEntry) void handleApprove()
                  }}
                  minRows={5}
                  maxRows={18}
                />
              </Field>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
                <Button variant="danger" onClick={handleDiscard} disabled={deleteQuestion.isPending}>
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Descartar entrada
                </Button>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button variant="secondary" onClick={handleExecute} disabled={previewSql.isPending} className="w-full sm:w-auto">
                    <Play className="h-4 w-4" strokeWidth={2} />
                    {previewSql.isPending ? 'Executando…' : 'Testar SQL'}
                  </Button>
                  {canValidateEntry && (
                    <Button variant="cta" onClick={handleApprove} disabled={updateQuestion.isPending || validatingQueue} className="w-full sm:w-auto">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                      {updateQuestion.isPending
                        ? 'Validando…'
                        : isEntryDirty
                          ? 'Validar alterações'
                          : selected.status === 'rejected'
                            ? 'Validar novamente'
                            : 'Validar e aprovar'}
                    </Button>
                  )}
                </div>
              </div>
              {selected.status === 'rejected' && !isEntryDirty && (
                <p className="mt-3 text-right text-xs text-[var(--text-muted)]">
                  Você pode editar a entrada ou tentar validar de novo.
                </p>
              )}

              {previewSql.data && (
                <div className="mt-5 -mx-6 -mb-6 overflow-hidden rounded-b-[14px]">
                  <PreviewTable data={previewSql.data} />
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg">Arquivo para download</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Confira a composição antes de gerar o JSON.
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              dirtyEntryCount > 0
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : exportQuery.isError || questions.length === 0
                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  : 'bg-[var(--success-soft)] text-[var(--success)]'
            }`}
          >
            {dirtyEntryCount > 0
              ? `${dirtyEntryCount} ${dirtyEntryCount === 1 ? 'alteração local' : 'alterações locais'}`
              : exportQuery.isError
                ? 'Falha ao conferir'
                : questions.length === 0
                  ? 'Sem entradas'
                  : exportQuery.isFetching
                    ? 'Conferindo arquivo…'
                    : 'Arquivo pronto'}
          </span>
        </div>

        <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-3" aria-label="Composição do arquivo">
          <li className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 sm:block sm:border-b-0 sm:border-r sm:py-0 sm:pr-4">
            <span className="text-[var(--text-muted)]">Aprovadas</span>
            <strong className="font-mono font-medium sm:mt-1 sm:block">{approvedCount} incluídas</strong>
          </li>
          <li className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 sm:block sm:border-b-0 sm:border-r sm:py-0 sm:pr-4">
            <span className="text-[var(--text-muted)]">Pendentes</span>
            <strong className="font-mono font-medium sm:mt-1 sm:block">
              {pendingCount} {pendingCount === 1 ? 'incluída' : 'incluídas'} com confirmação
            </strong>
          </li>
          <li className="flex items-center justify-between gap-3 py-2 sm:block sm:py-0">
            <span className="text-[var(--text-muted)]">Rejeitadas</span>
            <strong className="font-mono font-medium sm:mt-1 sm:block">
              {rejectedCount} {includeRejected ? 'incluídas' : 'excluídas'}
            </strong>
          </li>
        </ul>

        <Checkbox
          className="mt-5"
          checked={includeRejected}
          onChange={(e) => setIncludeRejected(e.target.checked)}
          label="Incluir entradas rejeitadas no arquivo"
          hint="Esta escolha fica explícita no resumo e altera o conteúdo baixado."
        />
        {dirtyEntryCount > 0 && (
          <p className="mt-4 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200" role="status">
            Valide ou reverta {dirtyEntryCount === 1 ? 'a alteração local' : `as ${dirtyEntryCount} alterações locais`} antes de baixar. Assim, o arquivo nunca difere do conteúdo revisado na tela.
          </p>
        )}
        {exportQuery.isError && (
          <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
            Não foi possível conferir a versão mais recente. Tente baixar novamente para refazer a consulta.
          </p>
        )}
        {!exportQuery.isError && exportQuery.data && (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {exportQuery.data.length} {exportQuery.data.length === 1 ? 'entrada prevista' : 'entradas previstas'} no arquivo atual.
          </p>
        )}
      </Card>

      <StepFooter
        left={
          <Button variant="ghost" onClick={() => navigate(`/r/${run.id}/questions`)}>
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            Voltar
          </Button>
        }
        right={
          <Button
            variant="cta"
            onClick={handleDownload}
            disabled={questions.length === 0 || dirtyEntryCount > 0 || validatingQueue}
            loading={exportQuery.isFetching}
            title={
              dirtyEntryCount > 0
                ? `Valide ${dirtyEntryCount} ${dirtyEntryCount === 1 ? 'alteração' : 'alterações'} antes de baixar`
                : undefined
            }
          >
            <Download className="h-4 w-4" strokeWidth={2} />
            Baixar JSON
          </Button>
        }
      />

      <RestartPipelineDialog
        open={restartOpen}
        onCancel={() => setRestartOpen(false)}
        onFresh={handleRestartFresh}
        onIncremental={handleRestartIncremental}
      />
      {dialog}
    </div>
  )
}
