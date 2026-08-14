import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LogOut, Moon, Sun } from 'lucide-react'
import { PipelineRail } from '../components/PipelineRail'
import { Button } from '../components/ui'
import { stageForPath } from '../state/stages'
import { useQuestions } from '../api/queries'
import type { RunResponse } from '../api/types'
import { useTheme } from '../lib/theme'
import { PipelineJobPulseProvider } from '../state/PipelineJobPulse'
import { usePipelineJobPulse } from '../state/PipelineJobPulseContext'

interface AppShellProps {
  run: RunResponse
  onDisconnect: () => void
  children: ReactNode
}

export function AppShell({ run, onDisconnect, children }: AppShellProps) {
  return (
    <PipelineJobPulseProvider runId={run.id}>
      <AppShellContent run={run} onDisconnect={onDisconnect}>
        {children}
      </AppShellContent>
    </PipelineJobPulseProvider>
  )
}

function AppShellContent({ run, onDisconnect, children }: AppShellProps) {
  const location = useLocation()
  const { resolved: theme, toggle: toggleTheme } = useTheme()
  const { pulse } = usePipelineJobPulse()
  const activeStage = stageForPath(location.pathname) ?? run.stage

  // Cheap and already cached by the time ParaphrasePage itself queries it —
  // only used here to know whether every entry is approved, so the rail's
  // last dot can show "done" (it has no further stage to be marked done by
  // reaching, unlike every earlier one).
  const questionsQuery = useQuestions(run.id)
  const questions = questionsQuery.data ?? []
  const pipelineComplete =
    run.stage === 'paraphrase' && questions.length > 0 && questions.every((q) => q.status === 'approved')

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--panel)]/85 backdrop-blur">
        <div className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5 md:min-h-14 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-6 md:px-8 md:py-0">
          <div className="min-w-0">
            <Link
              to={`/r/${run.id}/config`}
              className="inline-flex max-w-full items-baseline gap-2 rounded-sm"
              aria-label="PAIRS — configuração da sessão"
            >
              <span className="font-display text-base font-semibold">PAIRS</span>
              <span className="hidden text-xs text-[var(--text-muted)] lg:inline">
                Pipeline de geração de pares LN-SQL
              </span>
            </Link>
            <p className="truncate font-mono text-[11px] text-[var(--text-muted)] md:hidden">
              {run.dataset_id}
            </p>
          </div>

          <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:col-start-2 md:row-start-1">
            <PipelineRail
              runId={run.id}
              activeStage={activeStage}
              unlockedStage={run.stage}
              complete={pipelineComplete}
              pulse={pulse}
            />
          </div>

          <div className="col-start-2 row-start-1 flex items-center justify-end gap-1 md:col-start-3 md:gap-2">
            <div className="hidden text-right text-xs text-[var(--text-muted)] md:block">
              <p className="font-mono text-[var(--text)]">{run.dataset_id}</p>
              <p className="font-mono">#{run.id.slice(0, 8)}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
              aria-label={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={2} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={2} />
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={onDisconnect}
              title="Encerrar sessão"
              aria-label="Encerrar sessão"
            >
              <LogOut className="h-4 w-4" strokeWidth={2} />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-36 pt-6 md:px-8 md:pt-8 md:pb-28">{children}</main>
    </div>
  )
}
