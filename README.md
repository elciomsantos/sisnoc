# Plataforma NOC

Monitoramento centralizado do Digifort 7.4.1 (servidores de câmeras e
servidor dedicado às centrais de alarme), da rede e dos sistemas
SIGMON/SICAV/SIGAV, com eventos/incidentes consolidados.

**Bases:** `specs/especificacao.md` · `docs/modelos/modelos.md` (SPEC-01…12) ·
`plano-detalhado-implementacao-noc.md` (arquitetura, decisões D1–D9, roadmap
por fases). Este README é o resumo operacional — o detalhe está nessas bases.

## Estrutura

```text
apps/
  api/          NestJS — módulos/rotas das specs, Prisma (SPEC-02), health, OpenAPI /api/docs
  web/          Next.js — login, dashboard, equipamentos, incidentes, manutenção, admin
  mcp-server/   MCP somente-leitura p/ agente AI (tools noc_*, ver abaixo)
packages/contracts/   Tipos/enums compartilhados
infra/
  compose/      docker-compose.yml (SPEC-01) + .env.example
  config/       nginx, prometheus, blackbox, grafana/provisioning, zabbix
scripts/        inventário, descoberta, validação e importação de hosts
specs/  docs/modelos/   Especificações-base do projeto
```

**Stack pinada do scaffold** (upgrade avaliado na Fase 1): NestJS 10,
Prisma 6, Next.js 15 + React 19, Tailwind 3, TypeScript 5.7, PostgreSQL 16,
Redis 7 + BullMQ, Zabbix 7.0, Grafana 11.5, Prometheus/Blackbox restritos.

## Desenvolvimento local

```bash
pnpm install
pnpm --filter @noc/contracts build
pnpm --filter @noc/api prisma:generate
cp apps/api/.env.example apps/api/.env
pnpm --filter @noc/api start:dev     # API :3000 (health sem banco; ready reporta o estado)
pnpm --filter @noc/web dev           # Web :3001 (terminal separado)
```

Serviços da API são **stubs da Fase 5** (listas vazias no formato da SPEC-03,
mutações retornam 503 com TODO) — health, validação, erro padronizado e
OpenAPI já funcionam. Regras reais (auth JWT RS256, ingestão idempotente,
dedup, transições) são a Fase 5 do plano.

## Banco de dados (migration inicial — Fase 5)

A migration ainda não foi gerada (não há banco residente). Quando subir o
`noc-postgres` do compose: `pnpm --filter @noc/api prisma migrate dev --name init`,
adicionar `CREATE EXTENSION IF NOT EXISTS "pgcrypto";` e `"pg_trgm";` no SQL
gerado, revisar índices/uniques contra a SPEC-02 e commitar. Nunca aplicar em
produção sem dump prévio + rollback documentado.

## Infraestrutura

```bash
cp infra/compose/.env.example infra/compose/.env   # segredos: openssl rand -hex 24
chmod 600 infra/compose/.env
pnpm infra:config        # valida sem subir nada
docker compose --env-file infra/compose/.env -f infra/compose/docker-compose.yml up -d
```

Produção: layout `/opt/noc/{compose,config,data,logs,backups,secrets}`,
`.env` 0600 fora do Git, certificados em `infra/config/nginx/certs/`
(Fase 1). Só o nginx publica 80/443; imagens com `TODO Fase 1: pin homologado`
devem ser pinadas antes de produção (nunca `:latest`).

## Rastreamento de hosts (quando autorizado)

Fluxo completo e curto — nenhum passo roda sozinho:

```bash
scripts/inventario-host.sh                 # inventário somente-leitura do host
python3 scripts/descobrir_hosts.py <CIDRs-autorizados> --out descobertos.csv
# classificar (name/type/location/source) em hosts.csv:
# name,hostname,ip,type,zabbix_group,zabbix_template,location,source,external_ref,notes
python3 scripts/validar_hosts.py hosts.csv
python3 scripts/importar_hosts.py hosts.csv --out plano-importacao.json   # dry-run
ZBX_API_TOKEN=... ZBX_SNMP_COMMUNITY=... python3 scripts/importar_hosts.py hosts.csv \
  --apply --zabbix-url http://<zabbix-web>/api_jsonrpc.php
```

- Templates Zabbix 7.0 em `infra/config/zabbix/templates/` (Linux, Windows,
  switch SNMP, disco/RAID, link, câmera, DVR, Digifort, database, self),
  **validados por importação real (10/10)** num Zabbix descartável.
  Pré-requisitos por tipo estão no cabeçalho de cada YAML.
- Hosts Linux de infraestrutura: instalar os UserParameters somente-leitura
  de `infra/config/zabbix/agent/` (conf + scripts mdraid/smart/raid-hw/docker
  + sudoers mínimo) — nenhum comando corretivo automático.
- Importador é idempotente (cria ou atualiza, nunca apaga) e resolve
  grupo/template por nome; community SNMP só via env no apply, nunca no CSV.
  Rollback: desativar os hosts criados, usando `plano-importacao.json` como lista.

## MCP do NOC (agente AI, somente-leitura)

Servidor MCP (stdio) em `apps/mcp-server/`, registrado no `opencode.json`
como `noc`. Tools `GET` com `readOnlyHint`: `noc_health_status`,
`noc_list_incidents`, `noc_get_incident`, `noc_list_equipment`,
`noc_get_equipment_status`, `noc_list_recent_events`,
`noc_get_overview_metrics`. Credencial exclusiva `NOC_API_TOKEN` de serviço
somente-leitura (viewer) — sem escrita, sem acesso direto ao banco.

```bash
pnpm --filter @noc/mcp-server build   # gera dist/index.js (usado pelo opencode.json)
```

Configuração: `NOC_API_BASE_URL`, `NOC_API_TOKEN`, `NOC_API_TIMEOUT_MS`.
Sem backend no ar, as tools retornam erro tratável ao agente (sem crash).

Para rodar o cérebro do agente **dentro do servidor, sem internet** (Ollama
local na rede `noc-ai` internal, modelo `sisnoc-noc`): ver
**`agente-local-ollama.md`** (arquitetura, dimensionamento, provisionamento
air-gap, firewall e critérios de aceite offline). Alternativa com isolamento
mais forte — **IA em VM KVM dedicada** × SISNOC em Docker, com comparativo,
sizing do host e artefatos libvirt/cloud-init (`infra/kvm/`) — está na §10
do mesmo documento.

## Limites atuais

- Coleta Zabbix/Digifort e integrações SIGAV/SIGMON/SICAV dependem do
  inventário (Fase 0), dos contratos reais (Fases 1/4/7) — não há endpoint
  inventado além do que as specs definem.
- Dashboards completos do Grafana e self-monitoring externo: Fase 8.
