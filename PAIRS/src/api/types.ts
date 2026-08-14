// Mirrors benchmark_generator/domain/run.py, domain/models.py and the
// request/response shapes documented in docs/openapi.json. Keep these in
// sync by hand — there's no codegen step (see frontend section of
// docs/architecture.md for why: the schema is small and stable enough that
// a generator would add more ceremony than it saves).

export type RunStage = 'setup' | 'sql_generation' | 'sql_review' | 'questions' | 'paraphrase'

export type QuestionDifficulty = 'simple' | 'medium' | 'hard'

export type CurationStatus = 'pending' | 'approved' | 'rejected'

export type ValidationStatus =
  | 'valid'
  | 'discarded_no_rows'
  | 'discarded_max_retries'
  | 'discarded_db_error'
  | 'discarded_syntax_error'
  | 'discarded_ddl_found'
  | 'discarded_schema_mismatch'

export interface RunResponse {
  id: string
  dataset_id: string
  label: string | null
  stage: RunStage
  created_at: string
  updated_at: string
}

export interface CreateRunRequest {
  dataset_id: string
  ddl: string
  documentation?: string | null
  db_host: string
  db_port: number
  db_name: string
  db_user: string
  db_password: string
  sql_dialect?: string
  label?: string | null
  agent_configuration_id?: string | null
}

export interface ResumeRunRequest {
  db_password: string
}

export interface PreviewSQLRequest {
  sql: string
  limit?: number
}

export interface PreviewSQLResponse {
  rows: Record<string, unknown>[]
  truncated: boolean
  total?: number | null
}

export interface SQLResponse {
  id: string
  sql: string
  dialect: string
  description: string | null
  difficulty: QuestionDifficulty
  tables: string[]
  status: CurationStatus
  status_reason: string | null
}

export interface UpdateSQLRequest {
  sql?: string
  description?: string
}

export interface QuestionResponse {
  id: string | number
  parent_id: string | number | null
  dataset_id: string
  question: string
  difficulty: QuestionDifficulty
  sql: string | null
  // The persona's role name only (e.g. "médico") — not the full PersonaDTO
  // object. Mirrors QuestionResponse.persona: str | None in schemas.py.
  persona: string | null
  status: CurationStatus
  status_reason: string | null
}

export interface UpdateQuestionRequest {
  question?: string
  difficulty?: QuestionDifficulty
  sql?: string
  evidence?: string
}

export interface PersonaDTO {
  role: string
  description: string
}

export type PersonaResponse = PersonaDTO

export interface DifficultyCounts {
  simple?: number
  medium?: number
  hard?: number
}

export interface GenerateSQLRequest {
  num_queries?: number | null
  difficulties?: DifficultyCounts | null
  append?: boolean
}

export interface GenerateQuestionsRequest {
  personas?: PersonaDTO[] | null
  validate_sql_queries?: boolean
}

export interface GenerateParaphrasesRequest {
  num_paraphrases: number
}

export type JobKind = 'sql_generation' | 'question_generation' | 'paraphrase_generation'
export type JobStatus = 'pending' | 'running' | 'succeeded' | 'failed'
export type JobPhase = 'queued' | 'generating' | 'validating' | 'saving' | 'completed'

export interface JobResponse {
  id: string
  run_id: string
  kind: JobKind
  status: JobStatus
  phase: JobPhase
  progress_done: number
  progress_total: number
  result: Record<string, unknown> | null
  error: string | null
  created_at: string
  updated_at: string
  agent_configuration_id?: string | null
  agent_configuration_name?: string | null
}

export interface ModelProfile {
  provider: string
  model: string
  temperature: number | null
  timeout_seconds: number
  base_url: string | null
  credential_ref: string | null
  max_output_tokens: number | null
}

export interface AgentProfile {
  role: string
  model_profile: string
  max_attempts: number
  fallback_agents: string[]
  concurrency_limit: number | null
  tags: string[]
  enabled: boolean
}

export interface AgentConfigurationContent {
  default_model_profile: string
  model_profiles: Record<string, ModelProfile>
  agents: Record<string, AgentProfile>
  routing: { static_assignments: Record<string, string> }
  prompts: { prompts_dir: string; locale: string }
}

export interface AgentConfiguration {
  id: string
  name: string
  description: string | null
  owner_id: string | null
  is_default: boolean
  archived_at: string | null
  content: AgentConfigurationContent
  created_at: string
  updated_at: string
}

export interface AgentCatalog {
  providers: Array<{
    id: string
    label: string
    requires_credential: boolean
    supports_custom_base_url: boolean
    supports_temperature: boolean
    default_credential_ref: string | null
    models: string[]
  }>
  credentials: Array<{
    ref: string
    provider: string
    status: 'configured' | 'missing' | 'unknown_reference'
    source: string
  }>
  roles: Array<{ id: string; label: string; description: string }>
}

export interface AgentValidationResult {
  valid: boolean
  errors: Array<{ code: string; path: string; message: string }>
  warnings: Array<{ code: string; path: string; message: string }>
  content?: AgentConfigurationContent
}

export interface ExportRecord {
  id: string
  parent_id: string | null
  db_id: string
  question: string
  difficulty: QuestionDifficulty
  sql: string
  persona: string | null
}
