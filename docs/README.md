# Documentacao

Esta pasta concentra materiais de apoio para uso do PAIRS com schemas e contextos de dominio.

## Exemplos disponiveis

### Healthcare

Exemplo completo com schema SQL e documentacao funcional para simular um ambiente de operadora e prestadores de saude.

- DDL: [examples/healthcare/ddl.sql](./examples/healthcare/ddl.sql)
- Seed: [examples/healthcare/seed.sql](./examples/healthcare/seed.sql)
- Documentacao de negocio: [examples/healthcare/documentacao_exemplo.md](./examples/healthcare/documentacao_exemplo.md)

## Como usar no PAIRS

Na etapa 1 da interface:

1. envie o arquivo DDL como schema do banco;
2. carregue o seed no PostgreSQL para ter dados reais de teste;
3. envie a documentacao funcional para contextualizar o dominio;
4. conecte o PostgreSQL que contenha tabelas compativeis com o schema enviado.

Exemplo com `psql`:

```bash
psql -h localhost -p 5432 -U postgres -d healthcare_demo -f docs/examples/healthcare/ddl.sql
psql -h localhost -p 5432 -U postgres -d healthcare_demo -f docs/examples/healthcare/seed.sql
```

Se o banco `healthcare_demo` ainda nao existir, crie antes:

```bash
createdb -h localhost -p 5432 -U postgres healthcare_demo
```
