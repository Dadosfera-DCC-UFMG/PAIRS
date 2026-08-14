// Step 3: review/edit/discard generated SQL (mirrors step3.py). Every
// save always re-validates server-side and reports the verdict — never
// blocks the save on client-side syntax checking.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useRunOutletContext } from './RunLayout'
import {
  useDeleteSql,
  usePreviewSql,
  useSqls,
  useUpdateSql,
  useValidateAllSqls,
  PartialValidationError,
} from '../api/queries'
import { StatusBadge } from '../components/StatusBadge'
import { PreviewTable } from '../components/PreviewTable'
import { SqlEditor } from '../components/SqlEditor'
import { StepFooter } from '../components/StepFooter'
import { showToast } from '../components/Toast'
import { Button, ErrorMessage, Field, Input, ListItem, Skeleton, useConfirm } from '../components/ui'
import { useUnsavedGuard } from '../state/useUnsavedGuard'
import { neighbourInDirection, nextToReview } from '../state/reviewNavigation'
import { describeApiError, describeError, type DescribedError } from '../lib/describeError'
import { modifierKeyLabel } from '../lib/platform'
import { useReviewShortcuts } from '../state/useReviewShortcuts'
import { ApiError } from '../api/client'
import type { PreviewSQLResponse, SQLResponse } from '../api/types'

const MIN_SQL_ROWS = 4
const MAX_SQL_ROWS = 22

interface SqlDraft {
  sql: string
  description: string
}

const EMPTY_SQLS: SQLResponse[] = []
const DIFFICULTY_LABEL: Record<SQLResponse['difficulty'], string> = {
  simple: 'Simples',
  medium: 'Média',
  hard: 'Difícil',
}

function draftFor(item: SQLResponse): SqlDraft {
  return { sql: item.sql, description: item.description ?? '' }
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof PartialValidationError) return error.message
  return error instanceof ApiError ? error.message : fallback
}

export function SqlReviewPage() {
  const { run } = useRunOutletContext()
  const navigate = useNavigate()
  const sqlsQuery = useSqls(run.id)
  const updateSql = useUpdateSql(run.id)
  const deleteSql = useDeleteSql(run.id)
  const validateAll = useValidateAllSqls(run.id)
  const previewSql = usePreviewSql(run.id)
  const { confirm, dialog } = useConfirm()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, SqlDraft>>({})
  const detailRef = useRef<HTMLElement | null>(null)
  const [previewResult, setPreviewResult] = useState<{
    sqlId: string
    sql: string
    data: PreviewSQLResponse
  } | null>(null)
  const [previewError, setPreviewError] = useState<DescribedError | null>(null)

  const sqls = sqlsQuery.data ?? EMPTY_SQLS
  const selected = sqls.find((item) => item.id === selectedId) ?? sqls[0] ?? null
  const selectedError = describeError(selected?.status_reason)
  const selectedIndex = selected ? sqls.findIndex((item) => item.id === selected.id) : -1
  const draft = selected ? drafts[selected.id] ?? draftFor(selected) : null
  const approvedCount = sqls.filter((item) => item.status === 'approved').length
  const rejectedCount = sqls.filter((item) => item.status === 'rejected').length
  const reviewedCount = approvedCount + rejectedCount
  const completion = sqls.length ? Math.round((reviewedCount / sqls.length) * 100) : 0

  const dirtyIds = useMemo(
    () =>
      sqls
        .filter((item) => {
          const itemDraft = drafts[item.id]
          return (
            itemDraft !== undefined &&
            (itemDraft.sql !== item.sql || itemDraft.description !== (item.description ?? ''))
          )
        })
        .map((item) => item.id),
    [drafts, sqls],
  )

  // "Continuar" flushes dirty drafts before leaving, but the rail, the footer's
  // other buttons and a reload do not, so the guard covers everything else.
  const { allowNextNavigation } = useUnsavedGuard(dirtyIds.length, confirm)

  const isSelectedDirty = selected ? dirtyIds.includes(selected.id) : false
  const reviewQueue = sqls.filter(
    (item) => item.status === 'pending' || dirtyIds.includes(item.id),
  )
  // A rejected row can be validated again as-is: rejection is often a
  // transient failure (LLM repair, database blip), and requiring an edit
  // first made retrying impossible.
  const canValidateSelected = Boolean(
    selected && (selected.status !== 'approved' || isSelectedDirty),
  )
  const isBusy =
    updateSql.isPending || validateAll.isPending || deleteSql.isPending || previewSql.isPending

  useEffect(() => {
    if (!selected) return
    setSelectedId(selected.id)
    setDrafts((current) =>
      current[selected.id] ? current : { ...current, [selected.id]: draftFor(selected) },
    )
    setPreviewResult(null)
    setPreviewError(null)
    previewSql.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  function updateDraft(field: keyof SqlDraft, value: string) {
    if (!selected || !draft) return
    setDrafts((current) => ({
      ...current,
      [selected.id]: { ...draft, [field]: value },
    }))
    setPreviewResult(null)
    setPreviewError(null)
    previewSql.reset()
  }

  function selectItem(id: string) {
    if (previewSql.isPending) return
    setSelectedId(id)
  }

  function moveSelection(direction: -1 | 1) {
    const next = sqls[selectedIndex + direction]
    if (next) selectItem(next.id)
  }

  function moveToNextAfter(itemId: string) {
    const next = nextToReview(sqls, itemId)
    if (next) selectItem(next.id)
  }

  async function handleValidate() {
    if (!selected || !draft) return
    if (!draft.sql.trim()) {
      showToast('Escreva uma consulta SQL antes de validar.', 'error')
      return
    }

    try {
      const updated = await updateSql.mutateAsync({
        sqlId: selected.id,
        payload: { sql: draft.sql, description: draft.description },
      })
      setDrafts((current) => ({ ...current, [updated.id]: draftFor(updated) }))

      if (updated.status === 'approved') {
        showToast('Consulta validada e aprovada.', 'success')
        moveToNextAfter(updated.id)
      } else {
        showToast(updated.status_reason ?? 'A consulta não passou na validação.', 'error')
      }
    } catch (error) {
      showToast(errorMessage(error, 'Não foi possível validar a consulta.'), 'error')
    }
  }

  async function handlePreview() {
    if (!draft?.sql.trim()) {
      showToast('Escreva uma consulta SQL antes de testar.', 'error')
      return
    }
    setPreviewError(null)
    try {
      const request = { sqlId: selected?.id ?? '', sql: draft.sql }
      const data = await previewSql.mutateAsync(draft.sql)
      setPreviewResult({ ...request, data })
    } catch (error) {
      // A failed test is expected while curating, so it belongs next to the
      // editor with its full text reachable — not in a toast that disappears.
      const described =
        (error instanceof ApiError ? describeApiError(error.detail) : null) ??
        describeError(errorMessage(error, 'Não foi possível executar a consulta.'))
      setPreviewError(described)
    }
  }

  function syncDrafts(updated: SQLResponse[]) {
    setDrafts((current) => {
      const next = { ...current }
      for (const item of updated) next[item.id] = draftFor(item)
      return next
    })
  }

  async function validateItems(items: SQLResponse[]) {
    try {
      const result = await validateAll.mutateAsync(
        items.map((item) => {
          const itemDraft = drafts[item.id] ?? draftFor(item)
          return {
            sqlId: item.id,
            payload: { sql: itemDraft.sql, description: itemDraft.description },
          }
        }),
      )
      syncDrafts(result.updated)
      return result.updated
    } catch (error) {
      // A partial run still saved rows; keep those drafts in sync before the
      // failure travels up, so the ones that succeeded stop showing as dirty.
      if (error instanceof PartialValidationError) syncDrafts(error.updated)
      throw error
    }
  }

  async function handleValidateAll() {
    if (reviewQueue.length === 0) return
    const confirmed = await confirm({
      title: 'Validar fila?',
      description: `${reviewQueue.length} ${
        reviewQueue.length === 1 ? 'consulta será validada' : 'consultas serão validadas'
      } no banco de dados.`,
      confirmLabel: 'Validar fila',
    })
    if (!confirmed) return

    try {
      const updated = await validateItems(reviewQueue)
      const approved = updated.filter((item) => item.status === 'approved').length
      const rejected = updated.length - approved
      showToast(
        rejected > 0
          ? `${approved} ${approved === 1 ? 'aprovada' : 'aprovadas'}; ${rejected} ${
              rejected === 1 ? 'precisa' : 'precisam'
            } de correção.`
          : `${approved} ${approved === 1 ? 'consulta aprovada' : 'consultas aprovadas'}.`,
        rejected ? 'info' : 'success',
      )
      const firstRejected = updated.find((item) => item.status === 'rejected')
      if (firstRejected) selectItem(firstRejected.id)
    } catch (error) {
      showToast(errorMessage(error, 'A validação do conjunto foi interrompida.'), 'error')
    }
  }

  async function handleDiscard() {
    if (!selected) return
    const confirmed = await confirm({
      title: 'Descartar esta consulta?',
      description: 'A consulta será removida da fila de revisão. Essa ação não pode ser desfeita.',
      confirmLabel: 'Descartar',
      destructive: true,
    })
    if (!confirmed) return

    const next = sqls[selectedIndex + 1] ?? sqls[selectedIndex - 1]
    try {
      await deleteSql.mutateAsync(selected.id)
      setDrafts((current) => {
        const copy = { ...current }
        delete copy[selected.id]
        return copy
      })
      setSelectedId(next?.id ?? null)
      // The dialog restores focus to the discard button, which no longer
      // exists; without this the focus ring lands on <body>.
      requestAnimationFrame(() => detailRef.current?.focus())
      showToast('Consulta removida da revisão.')
    } catch (error) {
      showToast(errorMessage(error, 'Não foi possível descartar a consulta.'), 'error')
    }
  }

  async function handleContinue() {
    let availableApproved = approvedCount
    if (dirtyIds.length) {
      try {
        const changed = sqls.filter((item) => dirtyIds.includes(item.id))
        const updated = await validateItems(changed)
        availableApproved =
          sqls.filter((item) => item.status === 'approved' && !dirtyIds.includes(item.id)).length +
          updated.filter((item) => item.status === 'approved').length
      } catch (error) {
        showToast(errorMessage(error, 'Não foi possível validar as alterações.'), 'error')
        return
      }
    }

    if (!availableApproved) {
      showToast('Aprove ao menos uma consulta antes de continuar.', 'error')
      return
    }

    if (availableApproved < sqls.length) {
      const excluded = sqls.length - availableApproved
      const confirmed = await confirm({
        title: 'Continuar excluindo consultas?',
        description: `${availableApproved} ${
          availableApproved === 1 ? 'consulta aprovada seguirá' : 'consultas aprovadas seguirão'
        } para as perguntas. ${excluded} ${
          excluded === 1 ? 'consulta não aprovada ficará' : 'consultas não aprovadas ficarão'
        } de fora; você pode voltar para revisar depois.`,
        confirmLabel: 'Continuar com as aprovadas',
      })
      if (!confirmed) return
    }

    // The dirty drafts were just validated and written back, so the unsaved
    // guard has nothing left to protect — it just hasn't re-rendered yet.
    allowNextNavigation()
    navigate(`/r/${run.id}/questions`)
  }

  useReviewShortcuts({
    onMove: (direction) => {
      const next = neighbourInDirection(sqls, selected?.id ?? null, direction)
      if (next) selectItem(next.id)
    },
    onPrimary: () => {
      if (canValidateSelected && !isBusy) void handleValidate()
    },
    disabled: sqls.length === 0,
  })

  if (sqlsQuery.isLoading) {
    return (
      <div className="grid gap-4" aria-label="Carregando revisão de SQL">
        <div className="h-8 w-56 rounded-md bg-[var(--subtle)]" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }

  if (sqls.length === 0) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl">Revisão de SQL</h1>
        <p className="mt-2 text-[var(--text-muted)]">
          Nenhuma consulta gerada ainda. Volte à geração para criar a fila de revisão.
        </p>
        <Button variant="cta" onClick={() => navigate(`/r/${run.id}/sql-generation`)} className="mt-5">
          <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden />
          Gerar consultas
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1440px]">
      <header className="relative mb-6 flex flex-col gap-5 border-b border-[var(--border)] pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl">Revisar consultas SQL</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Verifique o resultado, ajuste quando necessário e valide no banco.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[var(--text-muted)]">
            {approvedCount} de {sqls.length} {sqls.length === 1 ? 'aprovada' : 'aprovadas'}
          </span>
          {reviewQueue.length > 0 && (
            <Button variant="secondary" onClick={handleValidateAll} disabled={isBusy}>
              <ListChecks className="h-4 w-4" strokeWidth={2} aria-hidden />
              {validateAll.isPending ? 'Validando fila…' : 'Validar fila'}
            </Button>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--subtle)] xl:absolute xl:left-0 xl:right-0 xl:top-full">
          <div
            className="h-full bg-[var(--color-brand-blue)] transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${completion}%` }}
          />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Fila de revisão</h2>
            <span className="text-xs text-[var(--text-muted)]">
              {reviewedCount}/{sqls.length}
            </span>
          </div>
          <ol className="flex gap-2 overflow-x-auto pb-2 lg:max-h-[calc(100vh-220px)] lg:flex-col lg:gap-1 lg:overflow-x-visible lg:overflow-y-auto lg:pr-1">
            {sqls.map((item, index) => {
              const itemDraft = drafts[item.id]
              const isDirty =
                itemDraft !== undefined &&
                (itemDraft.sql !== item.sql ||
                  itemDraft.description !== (item.description ?? ''))
              const isSelected = item.id === selected?.id
              return (
                <li key={item.id} className="w-[280px] shrink-0 lg:w-auto">
                  <ListItem
                    selected={isSelected}
                    current="step"
                    className="group"
                    onClick={() => selectItem(item.id)}
                  >
                    <span className="flex items-start gap-3">
                      <span className="mt-0.5 w-5 shrink-0 font-mono text-xs text-[var(--text-muted)]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {itemDraft?.description || item.description || 'Consulta sem descrição'}
                          </span>
                        </span>
                        <span className="mt-1 flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)]">
                            {DIFFICULTY_LABEL[item.difficulty]}
                          </span>
                          <StatusBadge status={item.status} dirty={isDirty} />
                        </span>
                      </span>
                    </span>
                  </ListItem>
                </li>
              )
            })}
          </ol>
        </aside>

        {selected && draft && (
          <section
            ref={detailRef}
            tabIndex={-1}
            className="min-w-0 self-start overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] focus:outline-none"
          >
            <div className="flex flex-col gap-4 border-b border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label="Consulta anterior"
                  onClick={() => moveSelection(-1)}
                  disabled={selectedIndex <= 0 || isBusy}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label="Próxima consulta"
                  onClick={() => moveSelection(1)}
                  disabled={selectedIndex >= sqls.length - 1 || isBusy}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
                <div className="ml-1">
                  <p className="text-xs text-[var(--text-muted)]">
                    Consulta {selectedIndex + 1} de {sqls.length}
                  </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{DIFFICULTY_LABEL[selected.difficulty]}</span>
                </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isSelectedDirty && (
                  <span className="text-xs text-amber-700 dark:text-amber-300">
                    Alterações não validadas
                  </span>
                )}
                <StatusBadge status={selected.status} dirty={isSelectedDirty} />
              </div>
            </div>

            {selected.status === 'rejected' && selectedError && (
              <div className="border-b border-[var(--danger)]/20 bg-[var(--danger-soft)] px-5 py-4">
                <ErrorMessage
                  title={selectedError.title}
                  description={selectedError.description}
                  full={selectedError.full}
                />
                {isSelectedDirty && (
                  <p className="mt-2 pl-6 text-xs text-[var(--text-muted)]">
                    Resultado da validação anterior — a consulta foi editada desde então.
                  </p>
                )}
              </div>
            )}

            <div className="p-5">
              <Field label="Descrição" htmlFor="sql-description">
                <Input
                  id="sql-description"
                  value={draft.description}
                  onChange={(event) => updateDraft('description', event.target.value)}
                  placeholder="O que esta consulta responde?"
                />
              </Field>

              <div className="mt-5 flex items-end justify-between gap-3">
                <label className="text-sm font-medium" htmlFor="sql-editor">
                  Consulta SQL
                </label>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {draft.sql.split('\n').length} linhas
                </span>
              </div>
              <div className="mt-2">
                <SqlEditor
                  id="sql-editor"
                  value={draft.sql}
                  onChange={(value) => updateDraft('sql', value)}
                  onValidateShortcut={handleValidate}
                  minRows={MIN_SQL_ROWS}
                  maxRows={MAX_SQL_ROWS}
                  aria-describedby="sql-editor-help"
                />
              </div>
              <p id="sql-editor-help" className="mt-2 text-xs text-[var(--text-muted)]">
                {modifierKeyLabel()} + Enter valida. ↑ e ↓ percorrem a fila.
              </p>

              <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <Button variant="danger" onClick={handleDiscard} disabled={isBusy} className="w-full sm:w-auto">
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Descartar consulta
                </Button>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="secondary" onClick={handlePreview} disabled={isBusy} className="w-full sm:w-auto">
                    <Play className="h-4 w-4" strokeWidth={2} />
                    {previewSql.isPending ? 'Executando…' : 'Testar SQL'}
                  </Button>
                  {canValidateSelected && (
                    <Button
                      variant="cta"
                      onClick={handleValidate}
                      disabled={isBusy || !draft.sql.trim()}
                      className="w-full sm:w-auto"
                    >
                      <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                      {updateSql.isPending
                        ? 'Validando…'
                        : isSelectedDirty
                          ? 'Validar alterações'
                          : selected.status === 'rejected'
                            ? 'Validar novamente'
                            : 'Validar e aprovar'}
                    </Button>
                  )}
                </div>
              </div>
              {selected.status === 'rejected' && !isSelectedDirty && (
                <p className="mt-3 text-right text-xs text-[var(--text-muted)]">
                  Tente validar novamente ou edite a consulta antes da próxima tentativa.
                </p>
              )}
            </div>

            {previewError && (
              <div className="border-t border-[var(--border)] bg-[var(--danger-soft)] px-5 py-4">
                <ErrorMessage
                  title={previewError.title}
                  description={previewError.description}
                  full={previewError.full}
                />
              </div>
            )}

            {previewResult &&
              previewResult.sqlId === selected.id &&
              previewResult.sql === draft.sql && (
              <div className="border-t border-[var(--border)]">
                <div className="flex items-center justify-between px-5 py-3">
                  <div>
                    <h3 className="text-sm font-semibold">Resultado do teste</h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      A prévia não altera o status da consulta.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    {previewResult.data.rows.length} linhas
                  </span>
                </div>
                <PreviewTable data={previewResult.data} />
              </div>
            )}
          </section>
        )}
      </div>

      <StepFooter
        left={
          <Button variant="ghost" onClick={() => navigate(`/r/${run.id}/sql-generation`)}>
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            Gerar mais
          </Button>
        }
        right={
          <Button
            variant="cta"
            onClick={handleContinue}
            disabled={isBusy || (approvedCount === 0 && dirtyIds.length === 0)}
          >
            {dirtyIds.length ? `Validar ${dirtyIds.length} e avançar` : 'Continuar'}
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Button>
        }
      />

      {dialog}
    </div>
  )
}
