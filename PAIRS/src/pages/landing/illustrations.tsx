// Illustrations for the five pipeline steps. DOM + CSS, no images: they reuse
// the app's own tokens, so these screenshots-that-aren't stay correct when the
// theme changes and cost nothing to download. They are decorative — the prose
// beside them carries the same information — so each one is aria-hidden.

import type { ReactNode } from 'react'
import { STEP_COLORS } from './colors'

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      aria-hidden
      className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--subtle)]/60 px-4 py-2">
        <span className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span className="ml-1 font-mono text-[11px] text-[var(--text-muted)]">{label}</span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function Row({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs ${className}`}
    >
      {children}
    </div>
  )
}

export function SetupIllustration() {
  return (
    <Frame label="POST /runs">
      <div className="flex flex-col gap-2">
        <Row>
          <span className="font-mono text-[var(--text-muted)]">schema.sql</span>
          <span className="ml-auto rounded-sm bg-[var(--success-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--success)]">
            DDL
          </span>
        </Row>
        <Row>
          <span className="font-mono text-[var(--text-muted)]">documentacao.md</span>
          <span className="ml-auto rounded-sm bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            contexto
          </span>
        </Row>
        <Row>
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--success)]" />
          <span className="font-mono text-[var(--text-muted)]">postgres://…/vendas</span>
          <span className="ml-auto text-[10px] text-[var(--text-muted)]">validar consultas</span>
        </Row>
        <Row>
          <span className="text-[var(--text-muted)]">Configuração de agente</span>
          <span className="ml-auto font-mono text-[10px] text-[var(--text)]">rev. 4</span>
        </Row>
      </div>
    </Frame>
  )
}

const GENERATED = [
  { sql: 'SELECT count(*) FROM pedidos WHERE status = \'pago\'', ok: true },
  { sql: 'SELECT c.nome, sum(p.total) FROM clientes c JOIN …', ok: true },
  { sql: 'SELECT * FROM pedido_items WHERE preco_unit > 0', ok: false },
]

export function GenerationIllustration() {
  return (
    <Frame label="jobs/sql-generation">
      <div className="mb-3 grid grid-cols-3 gap-2">
        {[
          { label: 'simples', value: 12 },
          { label: 'moderado', value: 18 },
          { label: 'difícil', value: 10 },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-center"
          >
            <p className="font-display text-lg leading-tight">{item.value}</p>
            <p className="text-[10px] text-[var(--text-muted)]">{item.label}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {GENERATED.map((item) => (
          <Row key={item.sql} className={item.ok ? '' : 'opacity-45'}>
            <span
              className={`truncate font-mono text-[11px] ${
                item.ok ? 'text-[var(--text)]' : 'text-[var(--text-muted)] line-through'
              }`}
            >
              {item.sql}
            </span>
            <span
              className="ml-auto shrink-0 font-mono text-[10px]"
              style={{ color: item.ok ? 'var(--success)' : 'var(--danger)' }}
            >
              {item.ok ? 'executou' : 'coluna inexistente'}
            </span>
          </Row>
        ))}
      </div>
    </Frame>
  )
}

export function ReviewIllustration() {
  return (
    <Frame label="POST /runs/{id}/preview">
      <pre className="mb-3 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--editor)] px-3 py-2 font-mono text-[11px] leading-5 text-[var(--text)]">
        <span className="text-[var(--color-brand-blue)]">SELECT</span> c.nome,{' '}
        <span className="text-[var(--color-brand-blue)]">sum</span>(p.total){'\n'}
        <span className="text-[var(--color-brand-blue)]">FROM</span> clientes c{'\n'}
        <span className="text-[var(--color-brand-blue)]">GROUP BY</span> c.nome
        <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-caret bg-[var(--text)] align-text-bottom" />
      </pre>
      <table className="w-full border-collapse text-left font-mono text-[11px]">
        <thead>
          <tr className="text-[var(--text-muted)]">
            <th className="border-b border-[var(--border)] pb-1 font-normal">nome</th>
            <th className="border-b border-[var(--border)] pb-1 font-normal">sum</th>
          </tr>
        </thead>
        <tbody className="text-[var(--text-muted)]">
          {[
            ['Ana Ribeiro', '18.420,00'],
            ['Bruno Alves', '12.005,50'],
            ['Carla Nunes', '9.870,20'],
          ].map(([nome, total]) => (
            <tr key={nome}>
              <td className="border-b border-[var(--border)] py-1">{nome}</td>
              <td className="border-b border-[var(--border)] py-1">{total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  )
}

export function QuestionsIllustration() {
  return (
    <Frame label="jobs/question-generation">
      <div className="mb-3 flex flex-wrap gap-2">
        {['Analista de vendas', 'Gerente regional', 'Diretor financeiro'].map((persona, index) => (
          <span
            key={persona}
            className="rounded-full border px-2.5 py-1 text-[11px]"
            style={{
              borderColor: index === 0 ? STEP_COLORS[3] : 'var(--border)',
              color: index === 0 ? STEP_COLORS[3] : 'var(--text-muted)',
            }}
          >
            {persona}
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <Row>
          <span className="text-[var(--text)]">
            “Quanto cada cliente faturou no último trimestre?”
          </span>
        </Row>
        <Row>
          <span className="text-[var(--text)]">
            “Quais regiões ficaram abaixo da meta em julho?”
          </span>
        </Row>
      </div>
    </Frame>
  )
}

export function ExportIllustration() {
  return (
    <Frame label="GET /runs/{id}/export">
      <div className="mb-3 flex flex-col gap-1.5">
        {[
          'Quanto cada cliente faturou no último trimestre?',
          'Qual foi o faturamento por cliente nos últimos 3 meses?',
          'Me mostra o total vendido para cada cliente no trimestre.',
        ].map((text, index) => (
          <div key={text} className="flex items-start gap-2 text-xs">
            <span
              className="mt-0.5 shrink-0 font-mono text-[10px]"
              style={{ color: index === 0 ? 'var(--text-muted)' : STEP_COLORS[4] }}
            >
              {index === 0 ? 'orig' : `v${index}`}
            </span>
            <span className="text-[var(--text-muted)]">{text}</span>
          </div>
        ))}
      </div>
      <pre className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--editor)] px-3 py-2 font-mono text-[11px] leading-5 text-[var(--text-muted)]">
        {`benchmark.json  ·  revisão conferida  ·  opções confirmadas`}
      </pre>
    </Frame>
  )
}
