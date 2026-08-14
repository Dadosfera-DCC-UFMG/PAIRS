import { Link } from 'react-router-dom'
import { ArrowRight, Bot } from 'lucide-react'
import { Button } from '../../components/ui'
import { Reveal } from '../../components/Reveal'
import { STEP_COLORS } from './colors'

interface FinalCtaProps {
  ctaLabel: string
}

export function FinalCta({ ctaLabel }: FinalCtaProps) {
  return (
    <>
      {/* Left-aligned like every other section, and with one dominant action:
          the agent-configurations link is a side road, so it reads as a link
          rather than a second button of equal weight. */}
      <section
        aria-labelledby="cta-title"
        className="relative overflow-hidden border-t border-[var(--border)]"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            background: `radial-gradient(40% 80% at 15% 100%, ${STEP_COLORS[4]} 0%, transparent 70%)`,
          }}
        />
        <div className="relative mx-auto max-w-[1200px] px-4 py-24 md:px-8 md:py-32">
          <Reveal className="max-w-2xl">
            <h2 id="cta-title" className="font-display text-3xl leading-tight md:text-5xl">
              Comece pelo esquema que você já tem
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-[var(--text-muted)]">
              Envie o DDL, conecte o banco e acompanhe as cinco etapas. A sessão fica disponível
              para você retomar depois.
            </p>

            <div className="mt-9">
              <Link to="/app">
                <Button variant="cta" size="lg">
                  {ctaLabel}
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
                </Button>
              </Link>
            </div>

            <Link
              to="/agent-configurations"
              className="mt-6 inline-flex items-center gap-2 text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
            >
              <Bot className="h-4 w-4" strokeWidth={2} aria-hidden />
              Configurar provedores e modelos do pipeline
            </Link>
          </Reveal>
        </div>
      </section>

      <footer className="border-t border-[var(--border)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-8 text-xs text-[var(--text-muted)] md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            <span className="font-display text-sm font-semibold text-[var(--text)]">PAIRS</span> ·
            Persona-Aware Intents for Real-world SQL
          </p>
          <p>Geração de benchmarks Text-to-SQL com validação por execução e curadoria humana.</p>
        </div>
      </footer>
    </>
  )
}
