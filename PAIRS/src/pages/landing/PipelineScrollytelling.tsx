// The centrepiece: the five real pipeline stages, walked through as the page
// scrolls. A sticky rail on the left tracks position and doubles as navigation;
// the panels on the right narrate one stage each.
//
// The rail deliberately mirrors components/PipelineRail (same order, same
// gradient) so that arriving in the app feels like continuing this page rather
// than entering a different product.

import { useCallback } from 'react'
import clsx from 'clsx'
import { Reveal } from '../../components/Reveal'
import { prefersReducedMotion, useActiveIndex } from '../../lib/useInView'
import { STEP_COLORS } from './colors'
import { LANDING_STEPS } from './steps'

export function PipelineScrollytelling() {
  const [refs, active] = useActiveIndex(LANDING_STEPS.length)

  const goToStep = useCallback(
    (index: number) => {
      refs.current[index]?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      })
    },
    [refs],
  )

  // 0 → 1 across the whole section, used to fill the line between the dots.
  const progress = active / (LANDING_STEPS.length - 1)

  return (
    <section
      id="como-funciona"
      aria-labelledby="como-funciona-title"
      className="landing-anchor mx-auto w-full max-w-[1200px] px-4 py-16 md:px-8 md:py-28"
    >
      <Reveal className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
          O pipeline
        </p>
        <h2
          id="como-funciona-title"
          className="mt-3 font-display text-3xl leading-tight md:text-4xl"
        >
          Cinco etapas, com decisões rastreáveis
        </h2>
        <p className="mt-4 text-base leading-7 text-[var(--text-muted)]">
          Validações automáticas sustentam a curadoria; aprovações, rejeições e exceções ficam
          claras antes de você avançar ou baixar o arquivo.
        </p>
      </Reveal>

      {/* Mobile rail: a thin strip that would be unusable as a sticky sidebar
          on a narrow screen, so it becomes a horizontal progress bar instead. */}
      <div className="sticky top-[57px] z-20 -mx-4 mt-10 border-y border-[var(--border)] bg-[var(--bg)]/90 px-4 py-2.5 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {String(active + 1).padStart(2, '0')}/{String(LANDING_STEPS.length).padStart(2, '0')}
          </span>
          <span className="truncate text-xs font-medium">{LANDING_STEPS[active].label}</span>
        </div>
        <div className="mt-2 h-0.5 w-full rounded-full bg-[var(--subtle)]">
          <div
            className="h-full rounded-full transition-[width] duration-[var(--duration-slow)] ease-out-expo"
            style={{
              width: `${progress * 100}%`,
              background: `linear-gradient(to right, ${STEP_COLORS[0]}, ${STEP_COLORS[4]})`,
            }}
          />
        </div>
      </div>

      <div className="mt-8 grid min-w-0 gap-x-16 md:mt-16 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="Etapas do pipeline"
          className="sticky top-28 hidden h-fit md:block"
          style={{ willChange: 'transform' }}
        >
          <ol className="relative flex flex-col gap-7">
            {/* Track and its fill sit behind the dots; the dots are 1.5rem
                wide, so the line is centred at 0.75rem. */}
            <span
              aria-hidden
              className="absolute bottom-3 left-3 top-3 w-px -translate-x-1/2 bg-[var(--border)]"
            />
            <span
              aria-hidden
              className="absolute left-3 top-3 w-px -translate-x-1/2 transition-[height] duration-[var(--duration-slow)] ease-out-expo"
              style={{
                height: `calc(${progress * 100}% - ${progress * 1.5}rem)`,
                background: `linear-gradient(to bottom, ${STEP_COLORS[0]}, ${STEP_COLORS[4]})`,
              }}
            />

            {LANDING_STEPS.map((step, index) => {
              const isActive = index === active
              const isPast = index < active
              const color = STEP_COLORS[index]

              return (
                <li key={step.label} className="relative">
                  <button
                    type="button"
                    onClick={() => goToStep(index)}
                    aria-current={isActive ? 'step' : undefined}
                    className="group flex w-full items-center gap-3 rounded-sm text-left"
                  >
                    <span
                      className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-[background-color,box-shadow,color] duration-[var(--duration-base)]"
                      style={
                        isActive
                          ? { background: 'var(--panel)', color, boxShadow: `inset 0 0 0 2px ${color}` }
                          : isPast
                            ? { background: color, color: '#fff' }
                            : { background: 'var(--subtle)', color: 'var(--text-muted)' }
                      }
                    >
                      {index + 1}
                    </span>
                    <span
                      className={clsx(
                        'text-xs leading-4 transition-colors duration-[var(--duration-base)]',
                        isActive
                          ? 'font-medium text-[var(--text)]'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text)]',
                      )}
                    >
                      {step.label}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <ol className="min-w-0 flex flex-col">
          {LANDING_STEPS.map((step, index) => (
            <li
              key={step.label}
              ref={(node) => {
                refs.current[index] = node
              }}
              className="flex flex-col justify-center py-10 md:min-h-[66vh] md:py-16"
            >
              <Reveal>
                <p
                  className="font-mono text-xs tracking-[0.18em]"
                  style={{ color: STEP_COLORS[index] }}
                >
                  {String(index + 1).padStart(2, '0')} · {step.label.toUpperCase()}
                </p>
                <h3 className="mt-3 font-display text-2xl leading-snug md:text-3xl">
                  {step.headline}
                </h3>
                <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-muted)]">
                  {step.body}
                </p>
                <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                  {step.points.map((point) => (
                    <li key={point} className="flex items-center gap-2 text-sm text-[var(--text)]">
                      <span
                        aria-hidden
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: STEP_COLORS[index] }}
                      />
                      {point}
                    </li>
                  ))}
                </ul>
              </Reveal>

              <Reveal delay={120} className="mt-8">
                {step.illustration}
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
