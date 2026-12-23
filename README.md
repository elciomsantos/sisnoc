# Plataforma NOC — estrutura inicial (scaffold executavel)

Monorepo montado a partir das specs existentes (`specs/especificacao.md`,
`modelos/modelos.md` SPEC-01..12, `plano-detalhado-implementacao-noc.md`).
**Estado:** estrutura + builds passando; regras de negocio, banco no ar e
integracoes reais sao as Fases seguintes do plano (servicos marcados como
stub/TODO nos arquivos). Nenhum dado de producao aqui ainda — Digifort,
SIGAV/SIGMON/SICAV e o host-alvo entram nas Fases 0/1/4/7.

## Estrutura

```text
apps/
  api/          NestJS (SPEC-08) — modulos e rotas da SPEC-03, Prisma da SPEC-02,
                health live/ready, OpenAPI em /api/docs (servicos stub Fase 5)
  web/          Next.js App Router (SPEC-07) — login, dashboard, equipamentos,
                incidentes, manutencao, admin, /tv (telas scaffold Fase 6)
  mcp-server/   MCP somente-leitura p/ agente AI (plano §7.1) — 8 tools noc_*
packages/
  contracts/    Tipos/enums compartilhados (@noc/contracts)
infra/
  compose/      docker-compose.yml (SPEC-01) + .env.example
  config/       nginx, prometheus, blackbox, grafana/provisioning, zabbix
docs/
  inventario-fase0.md   roteiro de inventario da Fase 0 (template)
```

Plano, decisoes D1–D10 e roadmap por fases: `plano-detalhado-implementacao-noc.md`
(plano original de fases em `plano-criacao-noc.md`).

## Versoes pinadas do scaffold

Majors estaveis conhecidas (upgrade p/ latest avaliado na Fase 1/9):
NestJS 10, Prisma 6, Next.js 15 + React 19, Tailwind 3, TypeScript 5.7,
class-validator 0.14. Imagens Docker usam referencias de familia com
`TODO Fase 1: pin homologado` — nunca `:latest` em producao.

## Desenvolvimento local

Pre-requisitos: Node >= 20, pnpm >= 9 (`corepack enable`), Docker (so p/ infra).

```bash
pnpm install
pnpm --filter @noc/contracts build
pnpm --filter @noc/api prisma:generate   # exige so o schema (sem banco)

# API (porta 3000) — health/live responde sem banco; ready reporta o estado
cp apps/api/.env.example apps/api/.env
pnpm --filter @noc/api start:dev

# Web (porta 3001, terminal separado)
pnpm --filter @noc/web dev
```

Banco local (Fase 5): subir so o Postgres do compose e gerar a migration
inicial — passo a passo em `apps/api/prisma/migrations/README.md`.

## Infraestrutura (Docker Compose)

```bash
cp infra/compose/.env.example infra/compose/.env   # gerar segredos: openssl rand -hex 24
chmod 600 infra/compose/.env
pnpm infra:config        # valida o compose sem subir nada
docker compose --env-file infra/compose/.env -f infra/compose/docker-compose.yml up -d
```

Em producao o layout alvo e `/opt/noc/{compose,config,data,logs,backups,secrets}`
com `.env` 0600 fora do Git (SPEC-01). Certificados TLS em
`infra/config/nginx/certs/` (Fase 1). So o nginx publica 80/443.

## Rastreamento de hosts (pronto para a Fase 0/2)

Kit completo e testado para quando for rastrear todos os hosts — ver
`docs/rastreamento-hosts.md`: inventario somente-leitura do host
(`scripts/inventario-host.sh`), descoberta conservadora em CIDR autorizado
(`scripts/descobrir_hosts.py`), CSV validado (`scripts/validar_hosts.py`,
modelo em `examples/hosts-exemplo.csv`), importacao idempotente para o
Zabbix com dry-run (`scripts/importar_hosts.py`) e **10 templates Zabbix 7.0
ja importados/validados** num servidor descartavel
(`infra/config/zabbix/templates/`). Nenhuma varredura real foi executada.

## MCP do NOC (agente AI, somente-leitura)

Ver `apps/mcp-server/README.md`. Resumo: `pnpm --filter @noc/mcp-server build`
e definir `NOC_API_BASE_URL`/`NOC_API_TOKEN` (viewer). Registrado em
`opencode.json` como MCP `noc`.

## O que NAO esta pronto (de proposito)

- Servicos da API sao stubs explicitos (501/503 ou listas vazias no formato
  da SPEC-03); health, validacao, filtro de erro padronizado e OpenAPI ja funcionam.
- Autenticacao/JWT RS256, ingestao idempotente, dedup e transicoes: Fase 5.
- Coleta Zabbix/Digifort e integracoes SIGAV/SIGMON/SICAV: Fases 2–4 e 7
  (dependem do inventario da Fase 0 e dos contratos reais).
- Dashboards Grafana completos e self-monitoring: Fase 8.
