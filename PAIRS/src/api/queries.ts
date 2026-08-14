// React Query hooks — one per api.ts method, plus job polling. Query keys
// are always ['resource', runId, ...] so a run's data never collides with
// another run's cache entry.

import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import { api } from './client'
import type {
  CreateRunRequest,
  GenerateParaphrasesRequest,
  GenerateQuestionsRequest,
  GenerateSQLRequest,
  JobResponse,
  PersonaDTO,
  QuestionResponse,
  RunStage,
  SQLResponse,
  UpdateQuestionRequest,
  UpdateSQLRequest,
  AgentConfigurationContent,
} from './types'

// -- runs -----------------------------------------------------------

export function useRun(runId: string | null) {
  return useQuery({
    queryKey: ['run', runId],
    queryFn: () => api.getRun(runId as string),
    enabled: Boolean(runId),
    retry: false,
  })
}

export function useCreateRun() {
  return useMutation({
    mutationFn: (payload: CreateRunRequest) => api.createRun(payload),
  })
}

export function useResumeRun() {
  return useMutation({
    mutationFn: ({ runId, dbPassword }: { runId: string; dbPassword: string }) =>
      api.resumeRun(runId, { db_password: dbPassword }),
  })
}

export function useSetRunStage(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (stage: RunStage) => api.setRunStage(runId as string, stage),
    onSuccess: (run) => queryClient.setQueryData(['run', runId], run),
  })
}

export function usePreviewSql(runId: string | null) {
  return useMutation({
    mutationFn: (sql: string) => api.previewSql(runId as string, { sql }),
  })
}

// -- sqls -------------------------------------------------------------

export function useSqls(runId: string | null) {
  return useQuery({
    queryKey: ['sqls', runId],
    queryFn: () => api.listSqls(runId as string),
    enabled: Boolean(runId),
  })
}

export function useUpdateSql(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ sqlId, payload }: { sqlId: string; payload: UpdateSQLRequest }) =>
      api.updateSql(runId as string, sqlId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<SQLResponse[]>(['sqls', runId], (current) =>
        current?.map((item) => (item.id === updated.id ? updated : item)),
      )
    },
  })
}

export function useDeleteSql(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sqlId: string) => api.deleteSql(runId as string, sqlId),
    onSuccess: (_, sqlId) => {
      queryClient.setQueryData<SQLResponse[]>(['sqls', runId], (current) =>
        current?.filter((item) => item.id !== sqlId),
      )
    },
  })
}

/**
 * Thrown when a bulk validation stops partway. Carries the rows that did make
 * it so the page can say "7 of 12 were validated" instead of just failing.
 */
export class PartialValidationError extends Error {
  updated: SQLResponse[]
  total: number
  cause: unknown

  constructor(updated: SQLResponse[], total: number, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : 'Erro desconhecido.'
    super(`${updated.length} de ${total} consultas foram validadas antes da interrupção. ${reason}`)
    this.name = 'PartialValidationError'
    this.updated = updated
    this.total = total
    this.cause = cause
  }
}

export function useValidateAllSqls(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (items: Array<{ sqlId: string; payload: UpdateSQLRequest }>) => {
      const results: SQLResponse[] = []
      for (const item of items) {
        try {
          const updated = await api.updateSql(runId as string, item.sqlId, item.payload)
          results.push(updated)
          queryClient.setQueryData<SQLResponse[]>(['sqls', runId], (current) =>
            current?.map((currentItem) => (currentItem.id === updated.id ? updated : currentItem)),
          )
        } catch (error) {
          // Rethrow rather than returning a "successful" result carrying an
          // error: swallowing it meant the global mutation onError never ran
          // and the queue silently stopped halfway. The partial progress rides
          // along on the error so callers can still report what got through.
          throw new PartialValidationError(results, items.length, error)
        }
      }
      return { updated: results, total: items.length }
    },
    onSuccess: (result) => {
      const byId = new Map(result.updated.map((item) => [item.id, item]))
      queryClient.setQueryData<SQLResponse[]>(['sqls', runId], (current) =>
        current?.map((item) => byId.get(item.id) ?? item),
      )
    },
  })
}

// -- questions --------------------------------------------------------

export function useQuestions(runId: string | null) {
  return useQuery({
    queryKey: ['questions', runId],
    queryFn: () => api.listQuestions(runId as string),
    enabled: Boolean(runId),
  })
}

export function useUpdateQuestion(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      questionId,
      payload,
    }: {
      questionId: string | number
      payload: UpdateQuestionRequest
    }) => api.updateQuestion(runId as string, questionId, payload),
    onSuccess: (updated) => {
      // Surgical, like the SQL mutations: re-fetching the whole list after a
      // one-row edit made every approval wait on a round-trip it didn't need.
      queryClient.setQueryData<QuestionResponse[]>(['questions', runId], (current) =>
        current?.map((item) => (item.id === updated.id ? updated : item)),
      )
      // The benchmark export is derived from these rows, so it is stale now.
      queryClient.invalidateQueries({ queryKey: ['export', runId] })
    },
  })
}

export function useDeleteQuestion(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (questionId: string | number) => api.deleteQuestion(runId as string, questionId),
    // Optimistic: the row leaves the list on click instead of lingering until
    // the server answers, and comes back if the delete fails.
    onMutate: async (questionId) => {
      await queryClient.cancelQueries({ queryKey: ['questions', runId] })
      const previous = queryClient.getQueryData<QuestionResponse[]>(['questions', runId])
      queryClient.setQueryData<QuestionResponse[]>(['questions', runId], (current) =>
        current?.filter((item) => item.id !== questionId),
      )
      return { previous }
    },
    onError: (_error, _questionId, context) => {
      if (context?.previous) queryClient.setQueryData(['questions', runId], context.previous)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['export', runId] }),
  })
}

// -- personas -----------------------------------------------------------

export function usePersonas(runId: string | null) {
  return useQuery({
    queryKey: ['personas', runId],
    queryFn: () => api.listPersonas(runId as string),
    enabled: Boolean(runId),
  })
}

export function useSavePersonas(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (personas: PersonaDTO[]) => api.savePersonas(runId as string, personas),
    onSuccess: (saved) => queryClient.setQueryData(['personas', runId], saved),
  })
}

// -- jobs ---------------------------------------------------------------

// Listed by what keeps polling rather than what stops it: an unrecognised
// status (a future "cancelled", a proxy rewriting the body) then ends the poll
// instead of spinning forever on something the client can't interpret.
const ACTIVE_JOB_STATUSES = new Set(['pending', 'running'])
const JOB_POLL_MS = 1500
// The poll used to run forever whenever the GET itself failed (API down, job id
// gone), hammering a dead server every 1.5s with no way out. A handful of
// consecutive failures is enough to conclude nobody is answering.
const MAX_JOB_POLL_FAILURES = 5

export function useJob(runId: string | null, jobId: string | null, options?: Pick<UseQueryOptions<JobResponse>, 'enabled'>) {
  return useQuery({
    queryKey: ['job', runId, jobId],
    queryFn: () => api.getJob(runId as string, jobId as string),
    enabled: Boolean(runId && jobId) && (options?.enabled ?? true),
    // The one query whose whole point is to be current.
    staleTime: 0,
    // Generation outlives the user's attention span: without this a job that
    // finishes in a hidden tab stays "running" until the tab is looked at again.
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      if (query.state.fetchFailureCount >= MAX_JOB_POLL_FAILURES) return false
      const status = query.state.data?.status
      // No data yet means the first request is still in flight; keep the timer
      // armed so polling starts as soon as it lands.
      if (status === undefined) return JOB_POLL_MS
      return ACTIVE_JOB_STATUSES.has(status) ? JOB_POLL_MS : false
    },
  })
}

/**
 * The run's jobs, used to recover the active one after a reload or a trip to
 * another step — the job id itself lives in component state, so without this
 * the UI would show an idle "generate" button while a job is still running
 * server-side, and a second click would race the first (the API answers 409,
 * but the user shouldn't have to hit it).
 */
export function useRunJobs(
  runId: string | null,
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  return useQuery({
    queryKey: ['jobs', runId],
    queryFn: () => api.listJobs(runId as string),
    enabled: Boolean(runId) && (options?.enabled ?? true),
    staleTime: 0,
    refetchInterval: options?.refetchInterval ?? false,
    refetchIntervalInBackground: Boolean(options?.refetchInterval),
  })
}

export function useStartSqlGeneration(runId: string | null) {
  return useMutation({
    mutationFn: (payload: GenerateSQLRequest) => api.startSqlGeneration(runId as string, payload),
  })
}

export function useStartQuestionGeneration(runId: string | null) {
  return useMutation({
    mutationFn: (payload: GenerateQuestionsRequest) => api.startQuestionGeneration(runId as string, payload),
  })
}

export function useStartParaphraseGeneration(runId: string | null) {
  return useMutation({
    mutationFn: (payload: GenerateParaphrasesRequest) => api.startParaphraseGeneration(runId as string, payload),
  })
}

// -- export ---------------------------------------------------------------

export function useExportBenchmark(runId: string | null, includeRejected: boolean) {
  return useQuery({
    queryKey: ['export', runId, includeRejected],
    queryFn: () => api.exportBenchmark(runId as string, includeRejected),
    enabled: Boolean(runId),
    // What the user is about to save to disk, so never reuse it silently:
    // the download path refetches before writing the file.
    staleTime: 0,
  })
}

// -- agent configurations -------------------------------------------------

export function useAgentCatalog() {
  // Providers and models the server was built with — it cannot change while
  // the page is open, so it is fetched once per session.
  return useQuery({
    queryKey: ['agent-catalog'],
    queryFn: api.getAgentCatalog,
    staleTime: Infinity,
  })
}

export function useAgentConfigurations() {
  return useQuery({
    queryKey: ['agent-configurations'],
    queryFn: api.listAgentConfigurations,
  })
}

export function useAgentConfiguration(configurationId: string | null) {
  return useQuery({
    queryKey: ['agent-configuration', configurationId],
    queryFn: () => api.getAgentConfiguration(configurationId as string),
    enabled: Boolean(configurationId),
  })
}

export function useCreateAgentConfiguration() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { name: string; description?: string | null }) =>
      api.createAgentConfiguration(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['agent-configurations'] }),
  })
}

export function useUpdateAgentConfiguration() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      configurationId,
      ...payload
    }: {
      configurationId: string
      name?: string
      description?: string | null
      is_default?: boolean
      content?: AgentConfigurationContent
    }) => api.updateAgentConfiguration(configurationId, payload),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['agent-configuration', variables.configurationId], data)
      // is_default moves between configurations, so the whole list is stale,
      // not just the one that was edited.
      queryClient.invalidateQueries({ queryKey: ['agent-configurations'] })
      // A run reads its configuration live, so an edit changes what it uses.
      queryClient.invalidateQueries({ queryKey: ['run-agent-configuration'] })
    },
  })
}

export function useArchiveAgentConfiguration() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (configurationId: string) => api.archiveAgentConfiguration(configurationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['agent-configurations'] }),
  })
}

export function useDuplicateAgentConfiguration() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (configurationId: string) => api.duplicateAgentConfiguration(configurationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['agent-configurations'] }),
  })
}

export function useRunAgentConfiguration(runId: string | null) {
  return useQuery({
    queryKey: ['run-agent-configuration', runId],
    queryFn: () => api.getRunAgentConfiguration(runId as string),
    enabled: Boolean(runId),
  })
}

export function useApplyRunAgentConfiguration(runId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (configurationId: string) =>
      api.applyRunAgentConfiguration(runId as string, configurationId),
    onSuccess: (configuration) =>
      queryClient.setQueryData(['run-agent-configuration', runId], configuration),
  })
}
