// Step 2: generate the initial SQL queries as a background job (mirrors
// step2.py). Auto-advances to sql-review the first time; revisiting this
// page later (e.g. from the pipeline rail) generates more on top of what
// exists, never replacing it, and offers a direct shortcut back to review
// without forcing another generation round.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Sparkles } from 'lucide-react'
import { useRunOutletContext } from './RunLayout'
import { useSqls, useStartSqlGeneration } from '../api/queries'
import { conflictingJobId, useJobRunner } from '../state/useJobRunner'
import { JobFailure } from '../components/JobStatus'
import { StepFooter } from '../components/StepFooter'
import { DifficultyPicker, type DifficultyCounts } from '../components/DifficultyPicker'
import { showToast } from '../components/Toast'
import { Button } from '../components/ui/Button'
import { ApiError } from '../api/client'

export function SqlGenerationPage() {
  const { run } = useRunOutletContext()
  const navigate = useNavigate()
  const sqlsQuery = useSqls(run.id)
  const startJob = useStartSqlGeneration(run.id)
  const queryClient = useQueryClient()
  const [counts, setCounts] = useState<DifficultyCounts>({ simple: 3, medium: 3, hard: 2 })

  const existingCount = sqlsQuery.data?.length ?? 0
  const hasExisting = existingCount > 0

  const jobRunner = useJobRunner(run.id, 'sql_generation', {
    onSucceeded: (job) => {
      // The job rewrote the run's SQL server-side; nothing else marks the
      // cached list stale, so the review step could otherwise open on the
      // pre-generation rows.
      queryClient.invalidateQueries({ queryKey: ['sqls', run.id] })
      const result = job.result as { generated?: number; approved?: number } | null
      const generated = result?.generated ?? 0
      const approved = result?.approved ?? 0
      showToast(
        `${approved} de ${generated} ${
          generated === 1 ? 'consulta gerada foi aprovada' : 'consultas geradas foram aprovadas'
        }.`,
        'success',
      )
      if (!hasExisting) navigate(`/r/${run.id}/sql-review`)
    },
  })

  const total = counts.simple + counts.medium + counts.hard

  async function handleGenerate() {
    if (total <= 0) return
    try {
      const job = await startJob.mutateAsync({
        difficulties: counts,
        append: hasExisting,
      })
      jobRunner.track(job.id)
    } catch (err) {
      // 409 means another tab (or a stale click) already started this work.
      // Attaching to it is what the user wanted anyway.
      const running = conflictingJobId(err)
      if (running) {
        jobRunner.track(running)
        showToast('Uma geração já estava em andamento. Acompanhando ela.', 'success')
        return
      }
      showToast(err instanceof ApiError ? err.message : 'Erro ao iniciar a geração.', 'error')
    }
  }

  return (
    <div className="w-full max-w-[1280px]">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl">Gerar consultas SQL</h1>
          <p className="mt-2 leading-6 text-[var(--text-muted)]">
            {hasExisting
              ? `${existingCount} ${
                  existingCount === 1 ? 'consulta aguarda' : 'consultas aguardam'
                } na revisão. Novas consultas serão adicionadas sem alterar as atuais.`
              : 'Defina a quantidade por dificuldade. As consultas serão validadas no PostgreSQL antes da revisão.'}
          </p>
        </div>
        {hasExisting && (
          <Button
            variant="secondary"
            onClick={handleGenerate}
            disabled={total <= 0 || jobRunner.isRunning || jobRunner.isReconciling}
            title={jobRunner.isRunning ? 'Uma geração já está em execução nesta sessão' : undefined}
          >
            <Sparkles className="h-4 w-4" strokeWidth={2} />
            {jobRunner.isRunning ? 'Gerando…' : 'Gerar mais'}
          </Button>
        )}
      </header>

      {jobRunner.lastFailed && (
        <div className="mt-6 max-w-2xl">
          <JobFailure
            job={jobRunner.lastFailed}
            onRetry={handleGenerate}
            onDismiss={jobRunner.dismissFailure}
          />
        </div>
      )}

      <div className="mt-6">
        <DifficultyPicker value={counts} onChange={setCounts} disabled={jobRunner.isRunning} />
      </div>

      {total > 30 && (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          {total} consultas é um lote grande: cada uma passa por uma chamada ao modelo e por uma
          execução no banco, então a geração deve levar vários minutos.
        </p>
      )}

      <StepFooter
        left={
          <Button variant="ghost" onClick={() => navigate(`/r/${run.id}/config`)}>
            Configuração
          </Button>
        }
        right={
          <>
            {!hasExisting && (
              <Button
                variant="cta"
                onClick={handleGenerate}
                disabled={total <= 0 || jobRunner.isRunning || jobRunner.isReconciling}
                title={jobRunner.isRunning ? 'Uma geração já está em execução nesta sessão' : undefined}
              >
                <Sparkles className="h-4 w-4" strokeWidth={2} />
                {jobRunner.isRunning ? 'Gerando…' : 'Gerar consultas'}
              </Button>
            )}
            {hasExisting && (
              <Button
                variant="cta"
                onClick={() => navigate(`/r/${run.id}/sql-review`)}
                disabled={jobRunner.isRunning}
              >
                Abrir revisão
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Button>
            )}
          </>
        }
      />
    </div>
  )
}
