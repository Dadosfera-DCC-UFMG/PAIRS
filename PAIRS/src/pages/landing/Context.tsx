// Why the project exists, in three beats: the field has benchmarks → they
// don't fit real databases → doing it by hand doesn't scale. Laid out as a
// descending chain rather than three equal cards, because the third point is
// the one the pipeline below answers.

import { Reveal } from '../../components/Reveal'
import { STEP_COLORS } from './colors'

const POINTS = [
  {
    title: 'Avaliação de sistemas Text-to-SQL',
    body: 'O universo de Text-to-SQL possui benchmarks bem estabelecidos para avaliar a qualidade dos sistemas, como BIRD e Spider.',
  },
  {
    title: 'Limitações das bases atuais',
    body: 'Essas bases nem sempre refletem a complexidade de bancos corporativos ou representam domínios específicos.',
  },
  {
    title: 'Desafio de escalabilidade',
    body: 'Criar manualmente pares de perguntas e SQLs não é escalável e possui alto custo operacional.',
  },
]

export function Context() {
  return (
    <section
      id="contexto"
      aria-labelledby="contexto-title"
      className="landing-anchor border-t border-[var(--border)] bg-[var(--panel)]"
    >
      <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-8 md:py-28">
        <Reveal>
          <h2 id="contexto-title" className="max-w-2xl font-display text-3xl leading-tight md:text-4xl">
            Por que gerar um benchmark próprio
          </h2>
        </Reveal>

        <ol className="mt-12 flex flex-col gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)]">
          {POINTS.map((point, index) => (
            <Reveal
              key={point.title}
              as="li"
              delay={index * 110}
              className="grid gap-3 bg-[var(--bg)] p-6 md:grid-cols-[4rem_18rem_1fr] md:items-baseline md:gap-8 md:p-8"
            >
              <span
                aria-hidden
                className="font-mono text-sm tracking-[0.16em]"
                style={{ color: STEP_COLORS[index] }}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="font-display text-lg leading-snug">{point.title}</h3>
              <p className="max-w-2xl text-base leading-7 text-[var(--text-muted)]">{point.body}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal delay={160} className="mt-10">
          <p className="text-base leading-7 text-[var(--text-muted)]">
            <span className="text-[var(--text)]">O PAIRS ataca a terceira lacuna:</span> automatiza
            a síntese e mantém a revisão humana nas decisões que importam.
          </p>
        </Reveal>
      </div>
    </section>
  )
}
