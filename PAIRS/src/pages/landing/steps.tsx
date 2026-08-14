// The five pipeline steps as narrated on the landing page. Labels come from
// PIPELINE_STAGES so the marketing copy can never drift from the rail the user
// meets inside the app; everything else here is landing-only narration.

import type { ReactNode } from 'react'
import { PIPELINE_STAGES } from '../../state/stages'
import {
  ExportIllustration,
  GenerationIllustration,
  QuestionsIllustration,
  ReviewIllustration,
  SetupIllustration,
} from './illustrations'

export interface LandingStep {
  label: string
  headline: string
  body: string
  points: string[]
  illustration: ReactNode
}

const NARRATION = [
  {
    headline: 'Comece pelo esquema e pela documentação',
    body: 'O DDL do banco e a documentação de domínio entram uma vez. A conexão com o Postgres sustenta testes e validações, e a configuração de agente escolhida fica registrada na sessão.',
    points: ['DDL + documentação', 'Conexão para validar consultas', 'Configuração de agente registrada'],
    illustration: <SetupIllustration />,
  },
  {
    headline: 'SQL sintetizado e conferido no banco',
    body: 'Você define quantas consultas quer por nível de dificuldade. Cada SQL gerado é executado contra o seu banco; o que não roda é descartado antes de chegar até você.',
    points: ['Volume por dificuldade', 'Execução valida cada consulta', 'Inválidos descartados'],
    illustration: <GenerationIllustration />,
  },
  {
    headline: 'Curadoria com o resultado à vista',
    body: 'Edite, aprove ou descarte cada consulta no editor SQL, com uma prévia das linhas que ela retorna. A decisão sobre o que entra no benchmark é sua.',
    points: ['Editor com destaque de sintaxe', 'Prévia das linhas retornadas', 'Aprovar, editar ou remover'],
    illustration: <ReviewIllustration />,
  },
  {
    headline: 'Personas transformam SQL em pergunta',
    body: 'Você descreve quem consulta esse banco. Cada consulta aprovada vira uma pergunta em linguagem natural, escrita do ponto de vista dessas personas e com o vocabulário de quem pergunta.',
    points: ['Personas editáveis', 'Uma pergunta por consulta', 'Revisão pergunta a pergunta'],
    illustration: <QuestionsIllustration />,
  },
  {
    headline: 'Paráfrases e exportação',
    body: 'Cada pergunta ganha variações que preservam a intenção e mudam a forma. Antes do download, você confere o que entra no JSON e confirma qualquer exceção de revisão.',
    points: ['Variações por pergunta', 'Exceções confirmadas', 'benchmark.json conferido'],
    illustration: <ExportIllustration />,
  },
]

export const LANDING_STEPS: LandingStep[] = PIPELINE_STAGES.map((stage, index) => ({
  label: stage.label,
  ...NARRATION[index],
}))
