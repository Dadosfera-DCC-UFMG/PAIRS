// Keyboard for the curation queues.
//
// Reviewing dozens of items was mouse-only: click a row, click approve, click
// the next row. These bindings let the whole pass happen from the keyboard,
// matching the Cmd+Enter that already existed inside the SQL editor.

import { useEffect } from 'react'

/** True when the event came from somewhere that owns its own key handling. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  // CodeMirror renders its editing surface as a contenteditable div.
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

interface ReviewShortcuts {
  /** Move the selection. Bound to ArrowUp/ArrowDown and k/j. */
  onMove: (direction: 1 | -1) => void
  /** Bound to Cmd/Ctrl+Enter. Skipped when it returns false-y availability. */
  onPrimary?: () => void
  /** Disables every binding, e.g. while a dialog is open or a job is running. */
  disabled?: boolean
}

export function useReviewShortcuts({ onMove, onPrimary, disabled = false }: ReviewShortcuts) {
  useEffect(() => {
    if (disabled) return

    function handle(event: KeyboardEvent) {
      // Cmd+Enter is deliberately allowed from inside the editor and the
      // textareas — that is where the user is when they finish an item.
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        if (!onPrimary) return
        event.preventDefault()
        onPrimary()
        return
      }

      // Plain keys must not steal typing, and no modifier combination should
      // shadow a browser shortcut.
      if (event.metaKey || event.ctrlKey || event.altKey || isTextEntry(event.target)) return

      if (event.key === 'ArrowDown' || event.key === 'j') {
        event.preventDefault()
        onMove(1)
      } else if (event.key === 'ArrowUp' || event.key === 'k') {
        event.preventDefault()
        onMove(-1)
      }
    }

    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [onMove, onPrimary, disabled])
}
