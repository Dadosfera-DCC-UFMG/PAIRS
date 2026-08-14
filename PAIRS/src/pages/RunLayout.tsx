import { useEffect } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AppShell } from '../layout/AppShell'
import { useRunSession } from '../state/useRunSession'
import { useSetRunStage } from '../api/queries'
import { api } from '../api/client'
import { clearStoredRunId } from '../state/runStorage'
import { clearRunCache } from '../state/clearRunCache'
import { useConfirm } from '../components/ui/useConfirm'
import { stageForPath, stageIndex } from '../state/stages'
import type { RunResponse } from '../api/types'

interface RunOutletContext {
  run: RunResponse
  onDisconnect: () => void
}

export function useRunOutletContext(): RunOutletContext {
  return useOutletContext<RunOutletContext>()
}

export function RunLayout() {
  const { run, isLoading } = useRunSession()
  const navigate = useNavigate()
  const location = useLocation()
  const setRunStage = useSetRunStage(run?.id ?? null)
  const { confirm, dialog } = useConfirm()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!run) return
    const stage = stageForPath(location.pathname)
    // Only ever move the persisted stage forward. Revisiting an earlier
    // step (e.g. to double-check SQL review after reaching Questions) must
    // not regress it — that used to lock the pipeline rail back down to
    // whatever stage you navigated to, making later stages unreachable
    // again until you re-did every step in order.
    if (stage && stageIndex(stage) > stageIndex(run.stage)) setRunStage.mutate(stage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.id, run?.stage, location.pathname])

  if (isLoading || !run) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <p className="text-[var(--text-muted)]">Carregando sessão…</p>
      </div>
    )
  }

  async function handleDisconnect() {
    const confirmed = await confirm({
      title: 'Encerrar sessão?',
      description: 'A conexão com o banco será fechada. Você pode retomar depois informando a senha novamente.',
      confirmLabel: 'Encerrar sessão',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await api.disconnectRun(run!.id)
    } finally {
      clearStoredRunId()
      // Otherwise resuming this same run would paint the rows cached here
      // before the server has confirmed any of them.
      clearRunCache(queryClient, run!.id)
      navigate('/app')
    }
  }

  return (
    <>
      <AppShell run={run} onDisconnect={handleDisconnect}>
        <Outlet context={{ run, onDisconnect: handleDisconnect }} />
      </AppShell>
      {dialog}
    </>
  )
}
