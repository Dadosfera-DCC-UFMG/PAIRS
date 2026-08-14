// Stops a navigation that would silently throw away edits.
//
// The curation steps keep edited SQL and question text in local drafts until
// the user validates or approves, and leaving the page — via the pipeline rail,
// the step footer, the top bar, or a browser reload — used to drop all of it
// without a word. The agent-config editor already guarded against this
// (ConfigurationEditor's beforeunload plus AgentConfigurationsPage's
// canLeaveDraft); this is the same idea, reusable and covering in-app
// navigation as well as unload.

import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import type { useConfirm } from '../components/ui'

type Confirm = ReturnType<typeof useConfirm>['confirm']

/**
 * @param dirtyCount How many items hold unsaved edits. Zero disables the guard.
 * @param confirm    From `useConfirm()` — the page already renders its dialog.
 */
export function useUnsavedGuard(dirtyCount: number, confirm: Confirm) {
  const isDirty = dirtyCount > 0
  const bypass = useRef(false)

  // Browser-level: reload, tab close, external link. The message itself is not
  // ours to write; browsers show their own.
  useEffect(() => {
    if (!isDirty) return
    const guard = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [isDirty])

  // In-app: every route change, including the pipeline rail's links.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (bypass.current) {
      bypass.current = false
      return false
    }
    return isDirty && currentLocation.pathname !== nextLocation.pathname
  })

  /**
   * Skip the guard for the next navigation. For flows that save the drafts
   * themselves and then move on: the save has happened, but React may not have
   * re-rendered with the clean state before `navigate` runs, so the guard would
   * otherwise ask about edits that are already persisted.
   */
  const allowNextNavigation = useCallback(() => {
    bypass.current = true
  }, [])

  useEffect(() => {
    if (blocker.state !== 'blocked') return

    let cancelled = false
    void (async () => {
      const leave = await confirm({
        title: 'Sair sem salvar?',
        description: `${dirtyCount} ${
          dirtyCount === 1 ? 'item tem alterações não salvas' : 'itens têm alterações não salvas'
        }. Sair agora descarta essas edições.`,
        confirmLabel: 'Sair e descartar',
        cancelLabel: 'Continuar editando',
        destructive: true,
      })
      if (cancelled) return
      if (leave) blocker.proceed()
      else blocker.reset()
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])

  return { allowNextNavigation }
}
