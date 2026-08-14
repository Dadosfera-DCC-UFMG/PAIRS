import type { AgentValidationResult } from '../../api/types'

export interface ValidationIssue {
  code: string
  path: string
  message: string
  severity: 'error' | 'warning'
}

export interface ValidationIndex {
  all: ValidationIssue[]
  /** Issues anchored to a specific control, keyed by the API's dot path. */
  byPath: Map<string, ValidationIssue[]>
  /**
   * Issues that could not be anchored to a field. They must still be shown
   * somewhere — an issue that silently disappears is worse than one shown in
   * the wrong place — so the editor renders these in the summary banner.
   */
  unanchored: ValidationIssue[]
}

/**
 * The API reports issues with dot-addressed paths like
 * `model_profiles.<profile>.credential_ref`, plus an empty path for failures
 * that reject the document as a whole. This turns them into a lookup the role
 * cards can read, and keeps track of what did not map to anything.
 */
export function indexValidation(
  result: AgentValidationResult | null,
  knownPaths: Set<string>,
): ValidationIndex {
  const empty: ValidationIndex = { all: [], byPath: new Map(), unanchored: [] }
  if (!result) return empty

  const all: ValidationIssue[] = [
    ...result.errors.map((item) => ({ ...item, severity: 'error' as const })),
    ...result.warnings.map((item) => ({ ...item, severity: 'warning' as const })),
  ]

  const byPath = new Map<string, ValidationIssue[]>()
  const unanchored: ValidationIssue[] = []

  for (const issue of all) {
    if (issue.path && knownPaths.has(issue.path)) {
      const bucket = byPath.get(issue.path)
      if (bucket) bucket.push(issue)
      else byPath.set(issue.path, [issue])
    } else {
      unanchored.push(issue)
    }
  }

  return { all, byPath, unanchored }
}

/** First message for a path, for use as a Field `error`. */
export function messageFor(index: ValidationIndex, path: string): string | undefined {
  return index.byPath.get(path)?.[0]?.message
}

export function severityFor(
  index: ValidationIndex,
  path: string,
): 'error' | 'warning' | undefined {
  const issues = index.byPath.get(path)
  if (!issues?.length) return undefined
  return issues.some((issue) => issue.severity === 'error') ? 'error' : 'warning'
}
