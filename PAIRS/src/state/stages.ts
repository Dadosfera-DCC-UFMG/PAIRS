import type { RunStage } from '../api/types'

// Route segment used when *arriving* at a run right after connecting.
// setup and sql_generation both land on the sql-generation page — nothing
// to curate yet at "setup" — mirroring step1.py's _STAGE_TO_STEP.
export const STAGE_PATH: Record<RunStage, string> = {
  setup: 'sql-generation',
  sql_generation: 'sql-generation',
  sql_review: 'sql-review',
  questions: 'questions',
  paraphrase: 'paraphrase',
}

export interface StageInfo {
  stage: RunStage
  path: string
  label: string
}

// The rail's five dots, in pipeline order — this is a real sequence
// (each stage depends on artifacts from the last), so numbering/ordering
// here encodes true information, not decoration. "Configuração" links to
// its own in-shell page (/r/:id/config), not STAGE_PATH.setup — that one
// is only where a run lands right after connecting.
export const PIPELINE_STAGES: StageInfo[] = [
  { stage: 'setup', path: 'config', label: 'Configuração' },
  { stage: 'sql_generation', path: 'sql-generation', label: 'Geração de SQL' },
  { stage: 'sql_review', path: 'sql-review', label: 'Revisão de SQL' },
  { stage: 'questions', path: 'questions', label: 'Personas e perguntas' },
  { stage: 'paraphrase', path: 'paraphrase', label: 'Paráfrases e exportação' },
]

export function stageIndex(stage: RunStage): number {
  return PIPELINE_STAGES.findIndex((s) => s.stage === stage)
}

// Reverse lookup: which stage does a route segment represent, for both
// RunLayout's stage-persistence effect and the pipeline rail's "you are
// here" highlight. Always the forward-most stage for a path — visiting
// "sql-generation" always means "sql_generation", never "setup".
const ROUTE_STAGE: Record<string, RunStage> = {
  config: 'setup',
  'sql-generation': 'sql_generation',
  'sql-review': 'sql_review',
  questions: 'questions',
  paraphrase: 'paraphrase',
}

export function stageForPath(pathname: string): RunStage | null {
  const segment = pathname.split('/').pop() ?? ''
  return ROUTE_STAGE[segment] ?? null
}
