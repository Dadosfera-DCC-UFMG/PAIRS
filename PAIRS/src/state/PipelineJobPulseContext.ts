import { createContext, useContext } from 'react'
import type { JobKind, JobResponse, RunStage } from '../api/types'

export type PipelinePulsePhase = 'running' | 'completing' | 'success' | 'failure'

export interface PipelinePulseState {
  jobId: string
  kind: JobKind
  stage: RunStage
  phase: PipelinePulsePhase
  job: JobResponse | null
  /** A shared clock tick for elapsed/stale copy without restarting CSS motion. */
  observedAt: number
}

export interface PipelineJobPulseContextValue {
  pulse: PipelinePulseState | null
  trackJob: (jobId: string, kind: JobKind) => void
  dismissFailure: (jobId: string) => void
}

export const PipelineJobPulseContext = createContext<PipelineJobPulseContextValue | null>(null)

export function usePipelineJobPulse() {
  const value = useContext(PipelineJobPulseContext)
  if (!value) throw new Error('usePipelineJobPulse must be used inside PipelineJobPulseProvider')
  return value
}

export function useOptionalPipelineJobPulse() {
  return useContext(PipelineJobPulseContext)
}
