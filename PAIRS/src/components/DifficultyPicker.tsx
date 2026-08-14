import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, SignalHigh, SignalLow, SignalMedium } from 'lucide-react'
import { NumberStepper } from './ui/NumberStepper'

export interface DifficultyCounts {
  simple: number
  medium: number
  hard: number
}

/**
 * Upper bound per level. Generation is one LLM call per query plus a
 * validation round-trip against the live database, so an unbounded field was
 * an easy way to start a job that runs for hours and bills for it — a bare
 * `type="number"` with `min` and no `max` also turns a cleared field into 0.
 */
export const MAX_PER_DIFFICULTY = 50

interface Level {
  key: keyof DifficultyCounts
  label: string
  Icon: typeof SignalLow
  summary: string
  details: string[]
  tone: string
}

const LEVELS: Level[] = [
  {
    key: 'simple',
    label: 'Simples',
    Icon: SignalLow,
    summary: 'Leitura direta de uma tabela.',
    tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    details: [
      'Usa no máximo uma tabela, sem JOIN, subconsulta ou CTE.',
      'Pode incluir agregações simples e HAVING.',
      'Responde por leitura direta, filtro ou ordenação dos dados.',
      'Exemplos: WHERE, ORDER BY, LIMIT ou GROUP BY com COUNT e SUM.',
    ],
  },
  {
    key: 'medium',
    label: 'Média',
    Icon: SignalMedium,
    summary: 'Cruza duas ou três tabelas.',
    tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    details: [
      'Cruza duas ou três tabelas com INNER, LEFT ou RIGHT JOIN.',
      'Pode incluir HAVING, uma subconsulta simples ou uma CTE.',
      'Aceita funções de janela sem partições aninhadas.',
      'Combina informações de mais de uma entidade do banco.',
    ],
  },
  {
    key: 'hard',
    label: 'Difícil',
    Icon: SignalHigh,
    summary: 'Combina lógica e relações complexas.',
    tone: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
    details: [
      'Usa quatro ou mais tabelas, ou auto-joins.',
      'Pode encadear CTEs, subconsultas correlacionadas e funções de janela.',
      'Aceita CASE WHEN e operações como UNION, INTERSECT e EXCEPT.',
      'Resolve análises multidimensionais ou comparações temporais.',
    ],
  },
]

interface DifficultyPickerProps {
  value: DifficultyCounts
  onChange: (value: DifficultyCounts) => void
  disabled?: boolean
}

export function DifficultyPicker({ value, onChange, disabled }: DifficultyPickerProps) {
  const [expanded, setExpanded] = useState<keyof DifficultyCounts | null>(null)
  const [summaryHeight, setSummaryHeight] = useState(0)
  const summaryRefs = useRef(new Map<keyof DifficultyCounts, HTMLSpanElement>())

  useLayoutEffect(() => {
    const summaries = Array.from(summaryRefs.current.values())
    if (summaries.length === 0) return

    const syncSummaryHeight = () => {
      setSummaryHeight(
        Math.max(...summaries.map((element) => Math.ceil(element.getBoundingClientRect().height))),
      )
    }

    syncSummaryHeight()
    const observer = new ResizeObserver(syncSummaryHeight)
    for (const summary of summaries) observer.observe(summary)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] gap-4">
      {LEVELS.map(({ key, label, Icon, summary, details, tone }) => {
        const isExpanded = expanded === key
        const panelId = `criteria-${key}`

        return (
          <section
            key={key}
            className="flex min-w-0 flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4"
          >
            <div className="flex items-center gap-3.5">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-md ${tone}`}>
                <Icon className="h-6 w-6" strokeWidth={2.25} aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold">{label}</h3>
                <p
                  className="mt-0.5 text-sm leading-5 text-[var(--text-muted)]"
                  style={{ minHeight: summaryHeight || undefined }}
                >
                  <span
                    ref={(element) => {
                      if (element) summaryRefs.current.set(key, element)
                      else summaryRefs.current.delete(key)
                    }}
                    className="block"
                  >
                    {summary}
                  </span>
                </p>
              </div>
            </div>

            <label htmlFor={`difficulty-${key}`} className="mt-5 text-sm font-medium">
              Quantidade
            </label>
            <NumberStepper
              id={`difficulty-${key}`}
              min={0}
              max={MAX_PER_DIFFICULTY}
              value={value[key]}
              disabled={disabled}
              onValueChange={(next) => onChange({ ...value, [key]: next })}
              aria-label={`Quantidade de consultas de dificuldade ${label.toLowerCase()}`}
              className="mt-2 h-14 w-full min-w-[16rem]"
            />

            <button
              type="button"
              onClick={() => setExpanded(isExpanded ? null : key)}
              aria-expanded={isExpanded}
              aria-controls={panelId}
              className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-md bg-[var(--editor)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text)]"
            >
              <span>{isExpanded ? 'Ocultar critérios' : 'Ver critérios'}</span>
              <ChevronDown
                className={`h-5 w-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`}
                strokeWidth={2}
                aria-hidden
              />
            </button>

            <div id={panelId} className="disclosure mt-2" data-open={isExpanded}>
              <div className="disclosure-inner rounded-md bg-[var(--editor)]">
                <ol className="space-y-2.5 p-3">
                  {details.map((line, index) => (
                    <li key={line} className="flex gap-2.5 text-sm leading-5 text-[var(--text-muted)]">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--subtle)] text-[10px] font-semibold text-[var(--text)]">
                        {index + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        )
      })}
    </div>
  )
}
