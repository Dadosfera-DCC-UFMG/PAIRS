// What you leave with. Shows the exported record's shape literally, because
// "a benchmark" is abstract until you see the four fields.

import { Reveal } from '../../components/Reveal'
import { STEP_COLORS } from './colors'

const FIELDS = [
  { name: 'id / parent_id', note: 'identificadores que preservam a relação entre original e paráfrase' },
  { name: 'db_id', note: 'a base de origem do par' },
  { name: 'question', note: 'a pergunta em linguagem natural, escrita para uma persona' },
  { name: 'sql', note: 'a consulta correspondente, comprovadamente executável' },
  { name: 'difficulty', note: 'simples, moderado ou difícil' },
  { name: 'persona', note: 'quem faria essa pergunta no seu domínio' },
]

export function OutputAnatomy() {
  return (
    <section
      id="saida"
      aria-labelledby="saida-title"
      className="landing-anchor border-t border-[var(--border)]"
    >
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-20 md:px-8 md:py-28 lg:grid-cols-2 lg:items-center">
        <Reveal className="min-w-0">
          <h2 id="saida-title" className="font-display text-3xl leading-tight md:text-4xl">
            O resultado é um arquivo JSON
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--text-muted)]">
            A exportação entrega um <code className="text-[var(--text)]">benchmark.json</code> com
            os pares aprovados e as exceções que você confirmar. Use para avaliar qualquer sistema
            Text-to-SQL, versione junto do seu código ou publique com o seu artigo.
          </p>

          <dl className="mt-8 flex flex-col gap-4">
            {FIELDS.map((field, index) => (
              <div key={field.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <dt
                  className="font-mono text-sm"
                  style={{ color: STEP_COLORS[index % STEP_COLORS.length] }}
                >
                  {field.name}
                </dt>
                <dd className="text-sm text-[var(--text-muted)]">{field.note}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Reveal delay={120} className="min-w-0">
          <pre className="max-w-full overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--editor)] p-5 font-mono text-[12px] leading-6 text-[var(--text-muted)]">
            {`[
  {
    "id": 42,
    "parent_id": null,
    "db_id": "vendas",
    "question": "Quantos pedidos foram pagos este mês?",
    "sql": "SELECT count(*) FROM pedidos WHERE status = 'pago'",
    "difficulty": "simples",
    "persona": "Analista de vendas"
  },
  …
]`}
          </pre>
        </Reveal>
      </div>
    </section>
  )
}
