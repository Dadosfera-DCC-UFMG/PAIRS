// Session recovery, the part Streamlit needed an injected iframe script for
// (see local_storage.py) — here it's just localStorage, no race to worry
// about since React owns the DOM directly.

const STORAGE_KEY = 'benchmark_run_id'

export function readStoredRunId(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

export function persistRunId(runId: string): void {
  localStorage.setItem(STORAGE_KEY, runId)
}

export function clearStoredRunId(): void {
  localStorage.removeItem(STORAGE_KEY)
}
