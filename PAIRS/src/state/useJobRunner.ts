// Shared by every step with a background job (SQL/question/paraphrase
// generation) — tracks the active job, polls it via useJob (React Query
// refetchInterval, see api/queries.ts), toasts once on success/failure, and
// hands the page the finished job for its own result-specific handling
// (counts, auto-advance, etc).
//
// The job id must survive more than this component: generations take minutes,
// and leaving the step (or reloading) used to drop the handle entirely, which
// re-enabled the generate button while the work was still running. Two jobs on
// one run overwrite each other's rows, so recovery happens on two levels —
// sessionStorage for an instant answer on reload, and the run's job list as
// the authority (it also catches a job started from another tab).

import { useCallback, useEffect, useRef, useState } from 'react'
import { useJob, useRunJobs } from '../api/queries'
import { ApiError } from '../api/client'
import { showToast } from '../components/Toast'
import type { JobResponse } from '../api/types'
import { useOptionalPipelineJobPulse } from './PipelineJobPulseContext'

export type JobKind = 'sql_generation' | 'question_generation' | 'paraphrase_generation'

const ACTIVE_STATUSES = new Set(['pending', 'running'])

function storageKey(runId: string, kind: JobKind) {
  return `pairs.job.${runId}.${kind}`
}

function readStoredJobId(runId: string | null, kind: JobKind): string | null {
  if (!runId) return null
  try {
    return sessionStorage.getItem(storageKey(runId, kind))
  } catch {
    // Private-mode Safari and friends. Losing the fast path is fine; the job
    // list below still recovers the job.
    return null
  }
}

function writeStoredJobId(runId: string | null, kind: JobKind, jobId: string | null) {
  if (!runId) return
  try {
    if (jobId) sessionStorage.setItem(storageKey(runId, kind), jobId)
    else sessionStorage.removeItem(storageKey(runId, kind))
  } catch {
    // ignore — see above
  }
}

/**
 * A 409 from a job-start endpoint carries the id of the job already running,
 * so the caller can attach to it instead of reporting a dead end.
 */
export function conflictingJobId(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const detail = error.detail as { job_id?: unknown } | null
  return typeof detail?.job_id === 'string' ? detail.job_id : null
}

interface UseJobRunnerOptions {
  onSucceeded?: (job: JobResponse) => void
}

export function useJobRunner(runId: string | null, kind: JobKind, options?: UseJobRunnerOptions) {
  const pipelinePulse = useOptionalPipelineJobPulse()
  const announceJob = pipelinePulse?.trackJob
  const dismissPulseFailure = pipelinePulse?.dismissFailure
  const [activeJobId, setActiveJobId] = useState<string | null>(() => readStoredJobId(runId, kind))
  // Kept after the job settles so a failure leaves a trace on screen instead of
  // vanishing with its toast.
  const [lastFailed, setLastFailed] = useState<JobResponse | null>(null)
  const jobQuery = useJob(runId, activeJobId)
  const settledJobId = useRef<string | null>(null)
  const recoveredFailure =
    pipelinePulse?.pulse?.phase === 'failure' && pipelinePulse.pulse.kind === kind
      ? pipelinePulse.pulse.job
      : null

  // A failure remains expanded in the global rail while the user is elsewhere.
  // Once its origin page is mounted, copy it locally before acknowledging the
  // rail so the detailed reason and retry action never disappear in between.
  useEffect(() => {
    const visibleFailure = lastFailed ?? recoveredFailure
    if (!visibleFailure || pipelinePulse?.pulse?.phase !== 'failure') return
    if (pipelinePulse.pulse.jobId !== visibleFailure.id) return
    if (!lastFailed) setLastFailed(visibleFailure)
    dismissPulseFailure?.(visibleFailure.id)
  }, [dismissPulseFailure, lastFailed, pipelinePulse?.pulse, recoveredFailure])

  const track = useCallback(
    (jobId: string | null) => {
      setActiveJobId(jobId)
      writeStoredJobId(runId, kind, jobId)
      if (jobId) {
        setLastFailed(null)
        announceJob?.(jobId, kind)
      }
    },
    [announceJob, runId, kind],
  )

  // Only asked for while nothing is being tracked: once a job is in hand, the
  // per-job poll is the cheaper source of truth.
  const jobsQuery = useRunJobs(runId, { enabled: activeJobId === null })

  useEffect(() => {
    if (activeJobId !== null || !jobsQuery.data) return
    const running = jobsQuery.data.find(
      (job) => job.kind === kind && ACTIVE_STATUSES.has(job.status),
    )
    if (running) {
      // Not a fresh start, so don't clear a failure the user hasn't read yet.
      setActiveJobId(running.id)
      writeStoredJobId(runId, kind, running.id)
    } else if (readStoredJobId(runId, kind)) {
      // Stored id refers to a job the server no longer has (API restarted, or
      // it finished while we were away). Drop it so the button unblocks.
      writeStoredJobId(runId, kind, null)
    }
  }, [activeJobId, jobsQuery.data, kind, runId])

  // The poll gives up after repeated failures (see useJob). Without this the
  // page would sit on "Gerando…" with a disabled button and nothing arriving.
  useEffect(() => {
    if (activeJobId && jobQuery.isError && jobQuery.failureCount >= 5) {
      showToast('Perdemos o contato com a geração em andamento. Recarregue a página.', 'error')
      track(null)
    }
  }, [activeJobId, jobQuery.isError, jobQuery.failureCount, track])

  useEffect(() => {
    const job = jobQuery.data
    if (!job || (job.status !== 'succeeded' && job.status !== 'failed')) return
    if (settledJobId.current === job.id) return
    settledJobId.current = job.id

    if (job.status === 'succeeded') {
      showToast('Concluído.', 'success')
      options?.onSucceeded?.(job)
    } else {
      setLastFailed(job)
      showToast(job.error ?? 'O job falhou.', 'error')
    }
    track(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobQuery.data])

  return {
    job: jobQuery.data ?? null,
    isRunning: activeJobId !== null,
    /** True while we still don't know whether a job is running (first load). */
    isReconciling: activeJobId === null && jobsQuery.isLoading,
    /** The last job that failed, until a new one is started or it's dismissed. */
    lastFailed: lastFailed ?? recoveredFailure,
    dismissFailure: () => {
      const failure = lastFailed ?? recoveredFailure
      if (failure) dismissPulseFailure?.(failure.id)
      setLastFailed(null)
    },
    track,
  }
}
