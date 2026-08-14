// Central place that notices "this run is no longer usable" and routes back
// to setup — whether the run row itself is gone (GET /runs/{id} 404) or,
// the more common case in practice, the run still exists but the live
// connection was dropped (API restarted, session_store evicted): every
// run-scoped query then 404s with "Run {id} is not connected" from
// get_run_context, even though GET /runs/{id} alone still succeeds. Since
// that can come from *any* query on the page (sqls, questions, jobs...),
// this hooks into the QueryClient's cache globally instead of one hook
// watching a single query.

import type { NavigateFunction } from 'react-router-dom'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'
import { showToast } from '../components/Toast'
import { clearStoredRunId, readStoredRunId } from './runStorage'
import { clearRunCache } from './clearRunCache'

let navigateRef: NavigateFunction | null = null
let queryClientRef: QueryClient | null = null
let handled = false

export function registerSessionRouter(navigate: NavigateFunction) {
  navigateRef = navigate
}

/** Lets this module purge the dead run's cache; set once, from main.tsx. */
export function registerQueryClient(queryClient: QueryClient) {
  queryClientRef = queryClient
}

export function handleQueryError(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 404) return
  if (!window.location.pathname.startsWith('/r/')) return
  if (handled || !navigateRef) return

  handled = true
  // Read before clearing: this run's rows are about to be unreachable, and
  // leaving them cached would make a later resume of the same run render
  // pre-disconnect data as if it were live.
  const lostRunId = readStoredRunId()
  clearStoredRunId()
  if (queryClientRef) clearRunCache(queryClientRef, lostRunId)
  showToast('A conexão com a sessão foi perdida. Informe a senha para retomar.', 'error')
  navigateRef('/app?lost=1', { replace: true })
  setTimeout(() => {
    handled = false
  }, 2000)
}
