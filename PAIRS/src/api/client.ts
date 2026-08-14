// Thin fetch wrapper mirroring benchmark_generator/application/web/api_client.py
// one method per endpoint, same param shapes. See docs/openapi.json for the
// authoritative contract.

import type {
  CreateRunRequest,
  ExportRecord,
  GenerateParaphrasesRequest,
  GenerateQuestionsRequest,
  GenerateSQLRequest,
  JobResponse,
  PersonaDTO,
  PersonaResponse,
  PreviewSQLRequest,
  PreviewSQLResponse,
  QuestionResponse,
  ResumeRunRequest,
  RunResponse,
  RunStage,
  SQLResponse,
  UpdateQuestionRequest,
  UpdateSQLRequest,
  AgentCatalog,
  AgentConfiguration,
  AgentConfigurationContent,
  AgentValidationResult,
} from './types'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(/\/$/, '')

export class ApiError extends Error {
  status: number | null
  /**
   * The raw `detail` from the response. Some endpoints send an object
   * (a short title plus the full database message) rather than a string,
   * so the UI can lead with the title and keep the rest behind a details view.
   */
  detail: unknown

  constructor(message: string, status: number | null = null, detail: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

/**
 * Default ceiling for a request. Without one, a backend that accepts the
 * connection and then stops answering leaves the query pending forever and the
 * UI spinning with no way to recover.
 */
const DEFAULT_TIMEOUT_MS = 30_000
/** Endpoints that legitimately take longer: they run SQL or build a file. */
const SLOW_TIMEOUT_MS = 120_000
/**
 * Editing a SQL re-validates it, which can go through the LLM repair loop.
 * Matches the server's own per-agent ceiling (llm/settings.py), so the client
 * gives up only after the request could no longer be doing useful work.
 */
const LLM_TIMEOUT_MS = 300_000

interface RequestOptions {
  timeoutMs?: number
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const timeout = AbortSignal.timeout(timeoutMs)

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: timeout,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError(
        `A API não respondeu em ${Math.round(timeoutMs / 1000)}s. Ela pode estar sobrecarregada.`,
      )
    }
    throw new ApiError(`Não foi possível conectar à API em ${BASE_URL}. Verifique se o servidor está no ar.`)
  }

  if (!response.ok) {
    const body = await response.text()
    let detail: unknown = body
    try {
      detail = JSON.parse(body).detail ?? body
    } catch {
      // body wasn't JSON — keep the raw text
    }
    const message =
      typeof detail === 'string'
        ? detail
        : ((detail as { title?: string; message?: string } | null)?.title ??
          (detail as { message?: string } | null)?.message ??
          JSON.stringify(detail))
    throw new ApiError(message, response.status, detail)
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  health: () => request<{ status: string }>('GET', '/health'),

  // -- runs -----------------------------------------------------------
  listRuns: () => request<RunResponse[]>('GET', '/runs'),
  getRun: (runId: string) => request<RunResponse>('GET', `/runs/${runId}`),
  createRun: (payload: CreateRunRequest) => request<RunResponse>('POST', '/runs', payload),
  resumeRun: (runId: string, payload: ResumeRunRequest) =>
    request<RunResponse>('POST', `/runs/${runId}/resume`, payload),
  setRunStage: (runId: string, stage: RunStage) =>
    request<RunResponse>('PATCH', `/runs/${runId}/stage`, { stage }),
  disconnectRun: (runId: string) => request<void>('DELETE', `/runs/${runId}/connection`),
  previewSql: (runId: string, payload: PreviewSQLRequest) =>
    request<PreviewSQLResponse>('POST', `/runs/${runId}/preview`, payload, {
      timeoutMs: SLOW_TIMEOUT_MS,
    }),

  // -- questions --------------------------------------------------------
  listQuestions: (runId: string) => request<QuestionResponse[]>('GET', `/runs/${runId}/questions`),
  updateQuestion: (runId: string, questionId: string | number, payload: UpdateQuestionRequest) =>
    request<QuestionResponse>('PATCH', `/runs/${runId}/questions/${questionId}`, payload, {
      timeoutMs: LLM_TIMEOUT_MS,
    }),
  deleteQuestion: (runId: string, questionId: string | number) =>
    request<void>('DELETE', `/runs/${runId}/questions/${questionId}`),

  // -- sqls -------------------------------------------------------------
  listSqls: (runId: string, includeRejected = true) =>
    request<SQLResponse[]>('GET', `/runs/${runId}/sqls?include_rejected=${includeRejected}`),
  updateSql: (runId: string, sqlId: string, payload: UpdateSQLRequest) =>
    request<SQLResponse>('PATCH', `/runs/${runId}/sqls/${sqlId}`, payload, {
      timeoutMs: LLM_TIMEOUT_MS,
    }),
  deleteSql: (runId: string, sqlId: string) => request<void>('DELETE', `/runs/${runId}/sqls/${sqlId}`),

  // -- personas -----------------------------------------------------------
  listPersonas: (runId: string) => request<PersonaResponse[]>('GET', `/runs/${runId}/personas`),
  savePersonas: (runId: string, personas: PersonaDTO[]) =>
    request<PersonaResponse[]>('PUT', `/runs/${runId}/personas`, { personas }),

  // -- jobs ---------------------------------------------------------------
  startSqlGeneration: (runId: string, payload: GenerateSQLRequest) =>
    request<JobResponse>('POST', `/runs/${runId}/jobs/sql-generation`, payload),
  startQuestionGeneration: (runId: string, payload: GenerateQuestionsRequest) =>
    request<JobResponse>('POST', `/runs/${runId}/jobs/question-generation`, payload),
  startParaphraseGeneration: (runId: string, payload: GenerateParaphrasesRequest) =>
    request<JobResponse>('POST', `/runs/${runId}/jobs/paraphrase-generation`, payload),
  getJob: (runId: string, jobId: string) => request<JobResponse>('GET', `/runs/${runId}/jobs/${jobId}`),
  listJobs: (runId: string) => request<JobResponse[]>('GET', `/runs/${runId}/jobs`),

  // -- export ---------------------------------------------------------------
  exportBenchmark: (runId: string, includeRejected = false) =>
    request<ExportRecord[]>(
      'GET',
      `/runs/${runId}/export?include_rejected=${includeRejected}`,
      undefined,
      { timeoutMs: SLOW_TIMEOUT_MS },
    ),

  // -- agent configurations -----------------------------------------------
  getAgentCatalog: () => request<AgentCatalog>('GET', '/agent-config/catalog'),
  listAgentConfigurations: () => request<AgentConfiguration[]>('GET', '/agent-configurations'),
  getAgentConfiguration: (configurationId: string) =>
    request<AgentConfiguration>('GET', `/agent-configurations/${configurationId}`),
  createAgentConfiguration: (payload: {
    name: string
    description?: string | null
    content?: AgentConfigurationContent
    is_default?: boolean
  }) => request<AgentConfiguration>('POST', '/agent-configurations', payload),
  updateAgentConfiguration: (
    configurationId: string,
    payload: {
      name?: string
      description?: string | null
      is_default?: boolean
      content?: AgentConfigurationContent
    },
  ) => request<AgentConfiguration>('PATCH', `/agent-configurations/${configurationId}`, payload),
  archiveAgentConfiguration: (configurationId: string) =>
    request<void>('DELETE', `/agent-configurations/${configurationId}`),
  duplicateAgentConfiguration: (configurationId: string) =>
    request<AgentConfiguration>('POST', `/agent-configurations/${configurationId}/duplicate`),
  validateAgentConfiguration: (configurationId: string, content: AgentConfigurationContent) =>
    request<AgentValidationResult>(
      'POST',
      `/agent-configurations/${configurationId}/validate`,
      { content },
    ),
  getRunAgentConfiguration: (runId: string) =>
    request<AgentConfiguration>('GET', `/runs/${runId}/agent-configuration`),
  applyRunAgentConfiguration: (runId: string, configurationId: string) =>
    request<AgentConfiguration>('PUT', `/runs/${runId}/agent-configuration`, {
      configuration_id: configurationId,
    }),
}
