import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '../../components/ui'
import { STEP_COLORS } from './colors'

// Three finished pairs, in the shape the exported benchmark actually has
// ({ question, sql, difficulty, persona }). Rotating them shows the output
// before the page has explained anything, which is the fastest way to say
// what this is.
const SAMPLES = [
  {
    persona: 'Analista de vendas',
    difficulty: 'simples',
    question: 'Quantos pedidos foram pagos este mês?',
    sql: "SELECT count(*)\nFROM pedidos\nWHERE status = 'pago'\n  AND data >= date_trunc('month', now());",
  },
  {
    persona: 'Gerente regional',
    difficulty: 'moderado',
    question: 'Qual região vendeu mais no último trimestre?',
    sql: 'SELECT r.nome, sum(p.total) AS receita\nFROM pedidos p\nJOIN regioes r ON r.id = p.regiao_id\nGROUP BY r.nome\nORDER BY receita DESC;',
  },
  {
    persona: 'Diretor financeiro',
    difficulty: 'difícil',
    question: 'Quais clientes caíram mais de 30% frente ao trimestre anterior?',
    sql: 'WITH trimestres AS (\n  SELECT cliente_id, date_trunc(\'quarter\', data) AS q,\n         sum(total) AS receita\n  FROM pedidos GROUP BY 1, 2\n)\nSELECT cliente_id FROM trimestres …',
  },
]

const ROTATION_MS = 5200

interface HeroProps {
  ctaLabel: string
}

export function Hero({ ctaLabel }: HeroProps) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  // Bumped on every manual pick so the interval below restarts from zero
  // instead of advancing a moment after the click.
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => setIndex((i) => (i + 1) % SAMPLES.length), ROTATION_MS)
    return () => clearTimeout(timer)
  }, [index, paused, cycle])

  const select = useCallback((next: number) => {
    setIndex(next)
    setCycle((c) => c + 1)
  }, [])

  const sample = SAMPLES[index]

  return (
    <section id="topo" className="relative overflow-hidden">
      {/* Brand wash. Sits behind everything, never intercepts a click. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] opacity-[0.16]"
        style={{
          background: `radial-gradient(60% 60% at 20% 30%, ${STEP_COLORS[0]} 0%, transparent 70%),
                       radial-gradient(50% 50% at 80% 20%, ${STEP_COLORS[4]} 0%, transparent 70%)`,
        }}
      />

      <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-4 pb-20 pt-16 md:px-8 md:pb-28 md:pt-24 lg:grid-cols-[1.05fr_1fr]">
        <div className="animate-fade-in">
          <h1 className="font-display text-4xl leading-[1.08] md:text-6xl">
            Benchmarks Text-to-SQL gerados a partir{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: `linear-gradient(100deg, ${STEP_COLORS[0]}, ${STEP_COLORS[4]})`,
              }}
            >
              do seu próprio banco
            </span>
            .
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-8 text-[var(--text-muted)]">
            O PAIRS sintetiza pares pergunta-SQL usando o esquema que você já tem. As consultas são
            executadas no Postgres, e cada decisão de revisão permanece explícita até a exportação.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/app">
              <Button variant="cta" size="lg">
                {ctaLabel}
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
              </Button>
            </Link>
            <a href="#como-funciona">
              <Button variant="secondary" size="lg">
                Ver como funciona
              </Button>
            </a>
          </div>
        </div>

        {/* min-height reserves the tallest sample so rotation never reflows. */}
        <div
          className="min-h-[22rem] rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.06)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              benchmark.json
            </span>

            <div className="flex items-center gap-1.5">
              {SAMPLES.map((item, i) => (
                <button
                  key={item.persona}
                  type="button"
                  onClick={() => select(i)}
                  aria-label={`Ver exemplo ${i + 1} de ${SAMPLES.length}`}
                  aria-current={i === index ? 'true' : undefined}
                  className="group py-2"
                >
                  <span
                    className="block h-[3px] overflow-hidden rounded-full transition-[width,background-color] duration-[var(--duration-slow)] ease-out-expo"
                    style={{
                      width: i === index ? '3rem' : '1rem',
                      background: i === index ? 'var(--subtle)' : 'var(--border)',
                    }}
                  >
                    {/* The fill doubles as a countdown: it takes exactly one
                        rotation to cross, so the automatic advance is
                        announced instead of just happening. Keyed so React
                        remounts it and the animation restarts each turn. */}
                    {i === index && (
                      <span
                        key={`${index}-${cycle}`}
                        className="block h-full origin-left animate-indicator-fill rounded-full"
                        style={
                          {
                            background: STEP_COLORS[2],
                            animationPlayState: paused ? 'paused' : 'running',
                            '--indicator-duration': `${ROTATION_MS}ms`,
                          } as CSSProperties
                        }
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Keyed so React swaps the subtree and the entry animation replays. */}
          <div key={index} className="artifact-swap mt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{
                  background: `color-mix(in srgb, ${STEP_COLORS[3]} 14%, transparent)`,
                  color: STEP_COLORS[3],
                }}
              >
                {sample.persona}
              </span>
              <span className="rounded-full bg-[var(--subtle)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                {sample.difficulty}
              </span>
            </div>

            <p className="mt-4 font-display text-lg leading-snug">{sample.question}</p>

            <pre className="mt-4 overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--editor)] px-3 py-3 font-mono text-[12px] leading-6 text-[var(--text-muted)]">
              {sample.sql}
            </pre>
          </div>
        </div>
      </div>
    </section>
  )
}
