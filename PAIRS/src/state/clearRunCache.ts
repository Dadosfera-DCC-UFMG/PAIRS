// Drops everything cached for a run when its session ends.
//
// Query keys are run-scoped, so a *different* run could never read these rows.
// The case this exists for is the same run being resumed: without a purge, the
// old sqls/questions/personas/export entries are still within gcTime and paint
// instantly as if they were current, before any refetch has confirmed the
// server still agrees.

import type { QueryClient } from '@tanstack/react-query'

const RUN_SCOPED_KEYS = ['run', 'sqls', 'questions', 'personas', 'export', 'job', 'jobs', 'run-agent-configuration']

export function clearRunCache(queryClient: QueryClient, runId: string | null) {
  if (!runId) return
  for (const key of RUN_SCOPED_KEYS) {
    queryClient.removeQueries({ queryKey: [key, runId] })
  }
}
