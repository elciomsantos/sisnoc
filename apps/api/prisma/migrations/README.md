# Migrations (Fase 5)

A migration inicial ainda **nao** foi gerada (nao ha banco no ar). Fluxo previsto:

1. Subir `noc-postgres` do compose (`infra/compose/docker-compose.yml`).
2. `pnpm --filter @noc/api prisma migrate dev --name init`
3. No SQL gerado em `prisma/migrations/<ts>_init/migration.sql`, adicionar no inicio:

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
```

4. Revisar o SQL contra a SPEC-02 de `modelos/modelos.md` §2.1 (indices, uniques,
   enums, defaults `gen_random_uuid()`) antes de commitar. Nao aplicar em
   producao sem dump previo + rollback documentado (SPEC-11).
