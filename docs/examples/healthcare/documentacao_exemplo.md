# Exemplo de Documentacao de Dominio: Healthcare

## Visao geral

Este exemplo representa um contexto de operadora de saude integrada a clinicas, hospitais e profissionais credenciados. O objetivo e permitir a geracao de consultas SQL sobre pacientes, atendimentos, diagnosticos, prescricoes e sinistros.

## Entidades principais

### `patients`

Representa os beneficiarios cadastrados na operadora.

- `patient_id`: identificador unico do paciente.
- `full_name`: nome completo do beneficiario.
- `birth_date`: data de nascimento.
- `gender`: genero informado no cadastro.
- `city` e `state_code`: localizacao principal do paciente.
- `insurance_plan`: nome do plano contratado.
- `registration_date`: data de entrada na base.
- `status`: situacao cadastral, por exemplo `active`, `inactive` ou `suspended`.

### `providers`

Contem os profissionais ou organizacoes que realizam atendimento.

- `provider_id`: identificador unico do prestador.
- `provider_name`: nome do profissional ou estabelecimento faturante.
- `specialty`: especialidade principal, como cardiologia ou pediatria.
- `provider_type`: categoria do prestador, como `doctor`, `clinic` ou `lab`.
- `accreditation_date`: data de credenciamento na rede.
- `active`: indica se o prestador esta habilitado para novos atendimentos.

### `facilities`

Cadastro de unidades fisicas onde os atendimentos ocorrem.

- `facility_type`: tipo da unidade, como `hospital`, `clinic` ou `diagnostic_center`.
- `bed_capacity`: quantidade de leitos quando aplicavel.
- `emergency_flag`: informa se a unidade possui pronto atendimento.

### `appointments`

Registro de interacoes assistenciais entre pacientes e prestadores.

- Cada atendimento referencia um paciente e um prestador.
- `facility_id` e opcional para permitir atendimentos remotos ou externos.
- `appointment_type` diferencia consultas, exames, retornos e teleatendimentos.
- `status` representa o estado do atendimento, como `scheduled`, `completed` ou `cancelled`.
- `booking_channel` indica se o agendamento veio por app, call center ou recepcao.

### `diagnoses`

Armazena os diagnosticos associados a um atendimento.

- Um atendimento pode ter um ou mais diagnosticos.
- `icd10_code` guarda o codigo padronizado CID-10.
- `chronic_flag` destaca condicoes cronicas.
- `severity_level` classifica a gravidade clinica.

### `prescriptions`

Lista medicamentos e orientacoes emitidas em um atendimento.

- Um atendimento pode gerar zero, uma ou varias prescricoes.
- `duration_days` representa a duracao prevista do tratamento.
- `generic_allowed` informa se o medicamento pode ser substituido por generico.

### `claims`

Representa o processo financeiro de sinistro ou reembolso relacionado ao atendimento.

- `claim_amount`: valor originalmente faturado.
- `approved_amount`: valor efetivamente aprovado pela operadora.
- `claim_status`: situacao do sinistro, como `submitted`, `approved`, `partially_approved` ou `denied`.
- `denial_reason`: justificativa em caso de glosa ou negacao.

## Regras de negocio

1. Um paciente pode ter varios atendimentos ao longo do tempo.
2. Um atendimento deve estar associado a exatamente um prestador.
3. Diagnosticos e prescricoes sempre dependem de um atendimento existente.
4. Nem todo atendimento gera sinistro, mas todo sinistro deve apontar para um atendimento valido.
5. Um sinistro negado pode conter `approved_amount` nulo ou zero, dependendo da politica operacional.

## Perguntas analiticas que esse dominio suporta

- Quais especialidades tiveram mais atendimentos concluidos no ultimo trimestre?
- Qual e a taxa de cancelamento por canal de agendamento?
- Quais diagnosticos cronicos aparecem com mais frequencia por faixa etaria?
- Quais prestadores concentram maior valor aprovado em sinistros?
- Em quais cidades ha maior volume de atendimentos de emergencia?

## Orientacao de uso no PAIRS

Use este arquivo como documentacao de contexto, o arquivo `ddl.sql` como schema de referencia e o arquivo `seed.sql` para popular o PostgreSQL com dados de teste. Juntos, eles ajudam o modelo a produzir SQLs mais coerentes com o dominio de healthcare e permitem validar consultas no banco.
