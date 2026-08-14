import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'pairs.theme'

function readStored(): ThemePreference {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

// `light-dark()` in index.css resolves against the computed `color-scheme`,
// which the `data-theme` attribute drives. Removing the attribute hands the
// decision back to the OS preference.
function apply(preference: ThemePreference) {
  const root = document.documentElement
  if (preference === 'system') delete root.dataset.theme
  else root.dataset.theme = preference
}

/** Applied before React mounts so the first paint already has the right theme. */
export function initTheme() {
  apply(readStored())
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readStored)

  useEffect(() => {
    apply(preference)
    if (preference === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, preference)
  }, [preference])

  const resolved: 'light' | 'dark' =
    preference === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : preference

  const toggle = useCallback(() => {
    setPreference(() => (resolved === 'dark' ? 'light' : 'dark'))
  }, [resolved])

  return { preference, resolved, setPreference, toggle }
}
