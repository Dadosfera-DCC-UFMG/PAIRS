# PAIRS
*Persona-Aware Intents for Real-world SQL*
### Uma Abordagem para Geração Automática de Pares de Consultas em Linguagem Natural–SQL

Este projeto implementa um processo automatizado de geração de benchmarks para sistemas *Text-to-SQL*, combinando geração de consultas SQL por níveis de dificuldade, definição de personas para simular perfis distintos de usuários e síntese de perguntas em linguagem natural associadas às consultas. O fluxo inclui validação automática das SQLs no banco-alvo e uma etapa final de curadoria humana (*Human-in-the-Loop*), permitindo revisar, refatorar e descartar pares antes da exportação do benchmark.

## Requisitos

- Python `>=3.12,<3.14`
- [Poetry](https://python-poetry.org/)
- Banco PostgreSQL acessível
- Chave de API do OpenAI (para geração de SQLs e perguntas) (colocar no .env `OPENAI_API_KEY=sua-chave`)

## Instalação com Poetry

Na raiz do projeto:

```bash
poetry install
```

Opcionalmente, entre no shell virtual:

```bash
$(poetry env activate)
```

## Executando a interface web

O projeto expõe o script `web` no Poetry, que inicia o Streamlit:

```bash
poetry run web
```

## Fluxo da interface (5 etapas)

Ao executar a aplicação e acessar a interface Web no navegador, o sistema organiza a geração do benchmark em um fluxo guiado com cinco etapas sequenciais:

### 1) Carregamento e conexão

O usuário informa o **Dataset ID**, faz upload dos arquivos de **schema SQL (DDL)** e **documentação** do banco, define o **diretório de saída** e configura a conexão com o **PostgreSQL**.

### 2) Geração e validação automática de SQLs

Define-se a quantidade de consultas por nível de dificuldade (**simples**, **moderado** e **difícil**). Em seguida, o sistema gera as SQLs e executa **validação automática no SGBD**, descartando consultas inválidas.

### 3) Revisão das SQLs geradas

A interface oferece um painel de curadoria para inspecionar, editar, executar (pré-visualizar resultados), salvar alterações e descartar consultas.

### 4) Configuração de personas e geração de perguntas

O usuário cadastra as personas e gera perguntas associadas às SQLs aprovadas, com possibilidade de revisão e ajuste das perguntas geradas.

### 5) Síntese de paráfrases e curadoria Human-in-the-Loop

O sistema gera paráfrases e apresenta uma etapa final de curadoria manual para os avaliadores inspecionarem, refatorarem ou descartarem pares antes da exportação final do benchmark.

## Arquivos de saída

No diretório definido em **Diretório de Saída**:

- `sqls.json`: SQLs iniciais gerados e revisados.
- `benchmark.json`: perguntas (originais + paráfrases) e SQLs associados.

## Scripts Poetry disponíveis
Definidos em `pyproject.toml`:
- `poetry run web` -> interface web (Streamlit)

