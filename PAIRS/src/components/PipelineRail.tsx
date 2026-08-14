import { Link } from 'react-router-dom'
import { PIPELINE_STAGES, stageIndex } from '../state/stages'
import type { JobKind, JobPhase, RunStage } from '../api/types'
import type { PipelinePulseState } from '../state/PipelineJobPulseContext'

// Defined in index.css so both themes get a legible variant of each accent —
// the raw brand hexes that used to live here dropped as low as 1.4:1 against
// the dark background. Shared with the landing page (pages/landing/colors.ts).
const DOT_COLORS = ['var(--step-1)', 'var(--step-2)', 'var(--step-3)', 'var(--step-4)', 'var(--step-5)']

const JOB_COPY: Record<
  JobKind,
  { running: string; singular: string; plural: string }
> = {
  sql_generation: {
    running: 'Gerando consultas SQL',
    singular: 'consulta SQL gerada',
    plural: 'consultas SQL geradas',
  },
  question_generation: {
    running: 'Gerando perguntas',
    singular: 'pergunta gerada',
    plural: 'perguntas geradas',
  },
  paraphrase_generation: {
    running: 'Gerando paráfrases',
    singular: 'paráfrase gerada',
    plural: 'paráfrases geradas',
  },
}

const PHASE_COPY: Record<JobKind, Record<JobPhase, string>> = {
  sql_generation: {
    queued: 'Preparando geração…',
    generating: 'Criando consultas SQL…',
    validating: 'Validando consultas',
    saving: 'Salvando consultas…',
    completed: 'Finalizando geração…',
  },
  question_generation: {
    queued: 'Preparando geração…',
    generating: 'Criando perguntas…',
    validating: 'Validando perguntas',
    saving: 'Salvando perguntas…',
    completed: 'Finalizando geração…',
  },
  paraphrase_generation: {
    queued: 'Preparando geração…',
    generating: 'Criando paráfrases…',
    validating: 'Processando perguntas-base',
    saving: 'Salvando paráfrases…',
    completed: 'Finalizando geração…',
  },
}

const ELAPSED_COPY_AFTER_MS = 30_000
const STALE_COPY_AFTER_MS = 20_000
const VERY_SLOW_AFTER_MS = 90_000

interface PipelineRailProps {
  runId: string
  /** The stage of the page currently being viewed — highlighted as "here". */
  activeStage: RunStage
  /** The run's furthest-reached stage — everything up to and including it is clickable. */
  unlockedStage: RunStage
  /** Every entry in the last stage is approved — marks the final dot done too, since it has no "next" stage to mark it done by reaching. */
  complete?: boolean
  /** A real backend generation job. Local batch actions never enter this state. */
  pulse?: PipelinePulseState | null
}

function generatedCount(pulse: PipelinePulseState): number | null {
  const generated = pulse.job?.result?.generated
  if (typeof generated === 'number') return generated
  if (pulse.job && pulse.job.progress_total > 0) return pulse.job.progress_done
  return null
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1_000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return remainder ? `${minutes}min ${remainder}s` : `${minutes}min`
}

function runningCaption(pulse: PipelinePulseState): string {
  const job = pulse.job
  if (!job) return 'Preparando geração…'

  const total = job.progress_total
  const done = Math.min(job.progress_done, total)
  let base = PHASE_COPY[pulse.kind][job.phase]

  const phaseHasCount =
    job.phase === 'validating' ||
    (pulse.kind === 'paraphrase_generation' && job.phase === 'generating')
  if (total > 0 && phaseHasCount) {
    const progressLabel =
      pulse.kind === 'paraphrase_generation' && job.phase === 'generating'
        ? 'Processando perguntas-base'
        : base.replace(/…$/, '')
    base = `${progressLabel} · ${done} de ${total}`
  }

  const createdAt = Date.parse(job.created_at)
  const updatedAt = Date.parse(job.updated_at)
  const elapsed = Number.isFinite(createdAt) ? pulse.observedAt - createdAt : 0
  const staleFor = Number.isFinite(updatedAt) ? pulse.observedAt - updatedAt : 0

  if (elapsed >= ELAPSED_COPY_AFTER_MS) base += ` · ${formatDuration(elapsed)}`
  if (staleFor >= STALE_COPY_AFTER_MS) {
    base += ` · sem atualização há ${formatDuration(staleFor)}`
  }
  if (staleFor >= VERY_SLOW_AFTER_MS) base = `Mais demorado que o normal · ${base}`

  return base
}

function pulseCaption(pulse: PipelinePulseState): string {
  if (pulse.phase === 'failure') return 'Falha na geração'
  if (pulse.phase === 'completing') return 'Finalizando geração…'

  const copy = JOB_COPY[pulse.kind]
  if (pulse.phase === 'success') {
    const count = generatedCount(pulse)
    if (count === null) return 'Geração concluída'
    return `${count} ${count === 1 ? copy.singular : copy.plural}`
  }

  return runningCaption(pulse)
}

function phaseAnnouncement(pulse: PipelinePulseState): string {
  if (pulse.phase === 'success') return 'Geração concluída.'
  if (pulse.phase === 'failure') return 'A geração falhou.'
  if (pulse.phase === 'completing') return ''
  return 'Geração iniciada.'
}

export function PipelineRail({
  runId,
  activeStage,
  unlockedStage,
  complete = false,
  pulse = null,
}: PipelineRailProps) {
  const activeIndex = stageIndex(activeStage)
  const unlockedIndex = stageIndex(unlockedStage)
  const doneThreshold = complete ? PIPELINE_STAGES.length : unlockedIndex
  const jobIndex = pulse ? stageIndex(pulse.stage) : -1
  const caption = pulse ? pulseCaption(pulse) : ''

  return (
    <nav
      aria-label="Progresso do pipeline"
      className="pipeline-rail"
      data-job-active={pulse ? 'true' : 'false'}
    >
      {PIPELINE_STAGES.map((info, index) => {
        const isDone = index < doneThreshold
        const isPageStage = index === activeIndex
        const isActive = isPageStage && !isDone
        const isJobStage = index === jobIndex
        // The existence of a job proves that its origin stage was reachable,
        // even if the persisted run stage has not caught up yet.
        const isReachable = index <= unlockedIndex || isJobStage
        const color = DOT_COLORS[index]
        const nextColor = DOT_COLORS[Math.min(index + 1, DOT_COLORS.length - 1)]

        const jobHasTotal = Boolean(pulse?.job && pulse.job.progress_total > 0)
        const progressTotal = pulse?.job?.progress_total ?? 0
        const progressDone = Math.min(pulse?.job?.progress_done ?? 0, progressTotal)
        const progress =
          pulse?.phase === 'success' || pulse?.phase === 'completing'
            ? 1
            : jobHasTotal
              ? progressDone / progressTotal
              : 0
        const jobAccent =
          pulse?.phase === 'failure'
            ? 'var(--danger)'
            : pulse?.phase === 'success'
              ? 'var(--success)'
              : color

        const dotStyle = isJobStage
          ? pulse?.phase === 'success' || pulse?.phase === 'failure'
            ? { background: jobAccent, color: 'var(--bg)' }
            : {
                background: 'var(--panel)',
                color,
                boxShadow: `inset 0 0 0 2px ${color}, 0 2px 10px color-mix(in srgb, ${color} 22%, transparent)`,
              }
          : isDone
            ? { background: color, color: 'var(--bg)' }
            : isActive
              ? { background: 'var(--panel)', color, boxShadow: `inset 0 0 0 2px ${color}` }
              : { background: 'var(--subtle)', color: 'var(--text-muted)' }

        const dot = (
          <span
            className="pipeline-stage-dot"
            data-job-phase={isJobStage ? pulse?.phase : undefined}
            style={dotStyle}
          >
            {isJobStage && pulse?.phase === 'failure' ? (
              <span className="text-xs font-bold" aria-hidden>
                !
              </span>
            ) : (isJobStage && pulse?.phase === 'success') || (!isJobStage && isDone) ? (
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden>
                <path
                  d="M3.5 8.5L6.5 11.5L12.5 4.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              index + 1
            )}
            {pulse && isPageStage && !isJobStage && (
              <span
                aria-hidden
                className="pipeline-page-marker"
                style={{ background: color }}
              />
            )}
          </span>
        )

        const label = (
          <span
            aria-hidden
            className="pipeline-stage-label"
            data-visible-mobile={isActive ? 'true' : 'false'}
          >
            {info.label}
          </span>
        )

        const href = `/r/${runId}/${info.path}`
        const controlLabel = isJobStage ? `${info.label}. ${caption}` : info.label
        const jobTitle = isJobStage
          ? pulse?.phase === 'failure'
            ? 'Falha na geração — abrir detalhes'
            : pulse?.phase === 'success'
              ? 'Geração concluída — abrir etapa'
              : 'Geração em andamento — abrir etapa'
          : undefined
        const content = isReachable ? (
          <Link
            to={href}
            aria-current={isPageStage ? 'step' : undefined}
            aria-label={controlLabel}
            title={jobTitle}
            className="pipeline-stage-control"
          >
            {dot}
            {label}
          </Link>
        ) : (
          <div className="pipeline-stage-control opacity-50" aria-label={controlLabel}>
            {dot}
            {label}
          </div>
        )

        const shouldRenderConnector = index < PIPELINE_STAGES.length - 1 || isJobStage

        return (
          <div
            key={info.stage}
            className="pipeline-stage"
            data-job-stage={isJobStage ? 'true' : 'false'}
            data-page-stage={isPageStage ? 'true' : 'false'}
          >
            {content}
            {shouldRenderConnector && (
              <div
                aria-hidden={!isJobStage}
                className="pipeline-connector"
                data-job-track={isJobStage ? 'true' : 'false'}
                data-phase={isJobStage ? pulse?.phase : undefined}
                role={isJobStage ? 'progressbar' : undefined}
                aria-label={isJobStage ? JOB_COPY[pulse!.kind].running : undefined}
                aria-valuetext={isJobStage ? caption : undefined}
                aria-valuemin={isJobStage && jobHasTotal ? 0 : undefined}
                aria-valuemax={isJobStage && jobHasTotal ? progressTotal : undefined}
                aria-valuenow={isJobStage && jobHasTotal ? progressDone : undefined}
                style={{
                  background: isJobStage
                    ? `color-mix(in srgb, ${jobAccent} 18%, var(--border))`
                    : `linear-gradient(to right, ${color}, ${nextColor})`,
                  opacity: isJobStage ? 1 : index < doneThreshold ? 1 : 0.25,
                }}
              >
                {isJobStage && (
                  <>
                    {jobHasTotal || pulse?.phase !== 'running' ? (
                      <span
                        className="pipeline-job-fill"
                        data-moving={pulse?.phase === 'running' && progress > 0 ? 'true' : 'false'}
                        style={{
                          background: `linear-gradient(to right, ${jobAccent}, ${pulse?.phase === 'running' ? nextColor : jobAccent})`,
                          transform: `scaleX(${progress})`,
                        }}
                      />
                    ) : (
                      <span
                        className="pipeline-job-sweep"
                        style={{
                          background: `linear-gradient(to right, transparent, ${color}, transparent)`,
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            )}
            {isJobStage && (
              <span
                className="pipeline-job-caption"
                data-phase={pulse?.phase}
                title={caption}
              >
                {caption}
              </span>
            )}
          </div>
        )
      })}
      <span className="sr-only" aria-live="polite">
        {pulse ? phaseAnnouncement(pulse) : ''}
      </span>
    </nav>
  )
}
