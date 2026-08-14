export interface DescribedError {
  /** Short, human statement of what went wrong. */
  title: string
  /** The error text itself, with the part already said by the title removed. */
  description: string
  /** Everything the backend sent, for the details view. */
  full: string
}

/**
 * Validation failures arrive as one long string that buries the useful part:
 *
 *   "Database error and LLM correction failed: Could not complete the
 *    'sql_repairer' step — every configured agent failed. sql_repairer_default
 *    attempt 1 [unknown]: Error code: 413 - {'error': {'message': ...
 *
 * The known prefixes are produced by `sql_validator.py`; matching them lets the
 * UI lead with a title someone can read at a glance and keep the rest as the
 * description. Anything unrecognised keeps its full text as the description
 * under a generic title, so no information is invented and none is lost.
 */
const KNOWN_PREFIXES: Array<{ match: RegExp; title: string }> = [
  {
    match: /^Database error and LLM correction failed:\s*/i,
    title: 'O banco recusou a consulta e a correção automática falhou',
  },
  {
    match: /^Syntax error and LLM correction failed:\s*/i,
    title: 'A consulta tem erro de sintaxe e a correção automática falhou',
  },
  {
    match: /^Maximum correction attempts reached\.?\s*(Last error:\s*)?/i,
    title: 'A correção automática esgotou as tentativas',
  },
  {
    match: /^The query returned no rows\.?\s*/i,
    title: 'A consulta não retornou nenhuma linha',
  },
  {
    match: /^The query contains DDL statements[^.]*\.\s*/i,
    title: 'A consulta contém comandos de DDL',
  },
]

const GENERIC_TITLE = 'A consulta não passou na validação'

export function describeError(raw: string | null | undefined): DescribedError | null {
  const full = (raw ?? '').trim()
  if (!full) return null

  for (const { match, title } of KNOWN_PREFIXES) {
    const found = full.match(match)
    if (!found) continue
    const remainder = full.slice(found[0].length).trim()
    // A prefix-only message is already the whole story; repeating it as the
    // description would just show the same sentence twice.
    return { title, description: remainder, full }
  }

  return { title: GENERIC_TITLE, description: full, full }
}

/**
 * The API sends preview failures as a structured detail; anything else
 * (network error, unexpected shape) still arrives as a plain string.
 */
export function describeApiError(detail: unknown): DescribedError | null {
  if (typeof detail === 'string') return describeError(detail)
  if (detail && typeof detail === 'object') {
    const record = detail as Record<string, unknown>
    const title = typeof record.title === 'string' ? record.title : null
    const message = typeof record.message === 'string' ? record.message : null
    if (title || message) {
      const parts = [
        message,
        record.detail ? `Detalhe: ${record.detail}` : null,
        record.hint ? `Sugestão: ${record.hint}` : null,
        record.sqlstate ? `SQLSTATE: ${record.sqlstate}` : null,
      ].filter(Boolean) as string[]
      return {
        title: title ?? GENERIC_TITLE,
        // The title already carries the first line of the message.
        description: title && message && message.startsWith(title) ? '' : (message ?? ''),
        full: parts.join('\n'),
      }
    }
  }
  return null
}
