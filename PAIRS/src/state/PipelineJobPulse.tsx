import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useJob, useRunJobs } from '../api/queries'
import type { JobKind, JobResponse, RunStage } from '../api/types'
import {
  PipelineJobPulseContext,
  type PipelineJobPulseContextValue,
  type PipelinePulsePhase,
  type PipelinePulseState,
} from './PipelineJobPulseContext'

const ACTIVE_STATUSES = new Set(['pending', 'running'])
const DISCOVERY_FALLBACK_MS = 4_000
const DISCOVERY_RECONCILE_MS = 30_000
const COMPLETION_FILL_MS = 220
const SUCCESS_HOLD_MS = 4_000
const CLOCK_TICK_MS = 1_000

const JOB_STAGE: Record<JobKind, RunStage> = {
  sql_generation: 'sql_generation',
  question_generation: 'questions',
  paraphrase_generation: 'paraphrase',
}

interface TrackedJob {
  id: string
  kind: JobKind
}

type PipelinePulseMessage =
  | { type: 'started'; runId: string; jobId: string; kind: JobKind }
  | { type: 'settled'; runId: string; job: JobResponse }

function newestActiveJob(jobs: JobResponse[] | undefined): JobResponse | null {
  if (!jobs) return null
  return (
    jobs
      .filter((job) => ACTIVE_STATUSES.has(job.status))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null
  )
}

function supportsBroadcastChannel() {
  return typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function'
}

export function PipelineJobPulseProvider({
  runId,
  children,
}: {
  runId: string
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const [tracked, setTracked] = useState<TrackedJob | null>(null)
  const [terminal, setTerminal] = useState<{
    job: JobResponse
    phase: Extract<PipelinePulsePhase, 'completing' | 'success' | 'failure'>
  } | null>(null)
  const [observedAt, setObservedAt] = useState(() => Date.now())
  const settledKey = useRef<string | null>(null)
  const completionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const hasBroadcastChannel = supportsBroadcastChannel()

  // BroadcastChannel makes starts instant across tabs. A slow reconciliation
  // poll remains for missed messages, reloads, and older browser behaviour.
  const idlePollMs = hasBroadcastChannel ? DISCOVERY_RECONCILE_MS : DISCOVERY_FALLBACK_MS
  const jobsQuery = useRunJobs(runId, {
    refetchInterval: tracked ? false : idlePollMs,
  })
  const discoveredJob = newestActiveJob(jobsQuery.data)

  useEffect(() => {
    if (!tracked && discoveredJob) {
      settledKey.current = null
      setTerminal(null)
      setTracked({ id: discoveredJob.id, kind: discoveredJob.kind })
      setObservedAt(Date.now())
    }
  }, [discoveredJob, tracked])

  const jobQuery = useJob(runId, tracked?.id ?? null)
  const liveJob = jobQuery.data ?? (discoveredJob?.id === tracked?.id ? discoveredJob : null)

  const clearTimers = useCallback(() => {
    if (completionTimer.current) clearTimeout(completionTimer.current)
    if (successTimer.current) clearTimeout(successTimer.current)
    completionTimer.current = null
    successTimer.current = null
  }, [])

  const clearPulse = useCallback(() => {
    clearTimers()
    settledKey.current = null
    setTerminal(null)
    setTracked(null)
    queryClient.invalidateQueries({ queryKey: ['jobs', runId] })
  }, [clearTimers, queryClient, runId])

  useEffect(() => {
    if (!hasBroadcastChannel) return

    const channel = new BroadcastChannel(`pairs.pipeline-job.${runId}`)
    channelRef.current = channel
    channel.onmessage = (event: MessageEvent<PipelinePulseMessage>) => {
      const message = event.data
      if (!message || message.runId !== runId) return

      if (message.type === 'started') {
        clearTimers()
        settledKey.current = null
        setTerminal(null)
        setTracked({ id: message.jobId, kind: message.kind })
        setObservedAt(Date.now())
        return
      }

      queryClient.setQueryData(['job', runId, message.job.id], message.job)
      setTracked((current) => current ?? { id: message.job.id, kind: message.job.kind })
      setObservedAt(Date.now())
    }

    return () => {
      channel.close()
      if (channelRef.current === channel) channelRef.current = null
    }
  }, [clearTimers, hasBroadcastChannel, queryClient, runId])

  useEffect(() => {
    if (!tracked || terminal) return
    setObservedAt(Date.now())
    const timer = window.setInterval(() => setObservedAt(Date.now()), CLOCK_TICK_MS)
    return () => window.clearInterval(timer)
  }, [terminal, tracked])

  useEffect(() => {
    if (!liveJob || ACTIVE_STATUSES.has(liveJob.status)) return

    const key = `${liveJob.id}:${liveJob.status}`
    if (settledKey.current === key) return
    settledKey.current = key

    queryClient.setQueryData<JobResponse[]>(['jobs', runId], (current) =>
      current?.map((job) => (job.id === liveJob.id ? liveJob : job)),
    )
    channelRef.current?.postMessage({ type: 'settled', runId, job: liveJob } satisfies PipelinePulseMessage)

    if (liveJob.status === 'succeeded') {
      // Let the track visibly reach 100% before the active node becomes a
      // check. The result then remains readable for the full hold interval.
      setTerminal({ job: liveJob, phase: 'completing' })
      completionTimer.current = setTimeout(() => {
        setTerminal({ job: liveJob, phase: 'success' })
        successTimer.current = setTimeout(clearPulse, SUCCESS_HOLD_MS)
      }, COMPLETION_FILL_MS)
      return
    }

    setTerminal({ job: liveJob, phase: 'failure' })
  }, [clearPulse, liveJob, queryClient, runId])

  // Mirror useJobRunner's lost-connection escape hatch: a global indicator
  // must not keep claiming that work is progressing after polling gave up.
  useEffect(() => {
    if (tracked && jobQuery.isError && jobQuery.failureCount >= 5) clearPulse()
  }, [clearPulse, jobQuery.failureCount, jobQuery.isError, tracked])

  useEffect(() => () => clearTimers(), [clearTimers])

  const trackJob = useCallback(
    (jobId: string, kind: JobKind) => {
      clearTimers()
      settledKey.current = null
      setTerminal(null)
      setTracked({ id: jobId, kind })
      setObservedAt(Date.now())
      channelRef.current?.postMessage({ type: 'started', runId, jobId, kind } satisfies PipelinePulseMessage)
    },
    [clearTimers, runId],
  )

  const dismissFailure = useCallback(
    (jobId: string) => {
      if (terminal?.phase === 'failure' && terminal.job.id === jobId) clearPulse()
    },
    [clearPulse, terminal],
  )

  const pulse = useMemo<PipelinePulseState | null>(() => {
    if (terminal) {
      return {
        jobId: terminal.job.id,
        kind: terminal.job.kind,
        stage: JOB_STAGE[terminal.job.kind],
        phase: terminal.phase,
        job: terminal.job,
        observedAt,
      }
    }
    if (!tracked) return null

    const kind = liveJob?.kind ?? tracked.kind
    return {
      jobId: tracked.id,
      kind,
      stage: JOB_STAGE[kind],
      phase: 'running',
      job: liveJob,
      observedAt,
    }
  }, [liveJob, observedAt, terminal, tracked])

  const value = useMemo<PipelineJobPulseContextValue>(
    () => ({ pulse, trackJob, dismissFailure }),
    [dismissFailure, pulse, trackJob],
  )

  return <PipelineJobPulseContext.Provider value={value}>{children}</PipelineJobPulseContext.Provider>
}
