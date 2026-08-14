// Used by every page under /r/:runId/*. Persists the run named in the URL
// as the "last session" for next visit. Redirecting back to setup when the
// run is gone or disconnected is handled globally by
// state/sessionLostRouter.ts (a QueryCache-level 404 watcher) — that covers
// both "the run row itself is gone" and "still exists but the live
// connection dropped", the latter of which this hook's own useRun() query
// alone would never see, since GET /runs/{id} doesn't need a live
// connection and stays 200 even after one is lost.

import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useRun } from '../api/queries'
import { persistRunId } from './runStorage'

export function useRunSession() {
  const { runId } = useParams<{ runId: string }>()
  const query = useRun(runId ?? null)

  useEffect(() => {
    if (runId) persistRunId(runId)
  }, [runId])

  return { runId: runId ?? null, run: query.data ?? null, isLoading: query.isLoading }
}
