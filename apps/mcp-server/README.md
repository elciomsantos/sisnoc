# noc-mcp-server — MCP somente-leitura do NOC

Servidor **MCP (stdio)** em paralelo ao desenvolvimento da plataforma NOC
(`plano-detalhado-implementacao-noc.md` §7.1). Expõe ferramentas `noc_*`
**somente-leitura (GET)** para agentes de AI consultarem a operação —
status, incidentes P1/P2, eventos, links, saúde do stack — **sem nunca
escrever** (sem ack/resolve, sem acesso direto ao PostgreSQL).

## Tools (8)

| Tool | Endpoint NOC (SPEC-03) |
|---|---|
| `noc_health_status` | `GET /health/ready` (sem auth) |
| `noc_list_incidents` | `GET /api/v1/incidents?status&severity&equipment&page&pageSize` |
| `noc_get_incident` | `GET /api/v1/incidents/{id}` |
| `noc_list_equipment` | `GET /api/v1/equipment?type&status&location&q&page&pageSize` |
| `noc_get_equipment_status` | `GET /api/v1/equipment/{id}/status` |
| `noc_list_recent_events` | `GET /api/v1/events?source&severity&equipment&from&to&page&pageSize` |
| `noc_get_tv_panel` | `GET /api/v1/panels/tv` |
| `noc_get_overview_metrics` | `GET /api/v1/metrics/overview` |

Todas com `readOnlyHint: true`. Paginação segue o contrato da API (padrão
50, máx. 200). Erros da API voltam como resultado `isError` ao agente —
o servidor **não derruba** se o backend estiver fora do ar.

## Segurança

- Credencial exclusiva do agente: `NOC_API_TOKEN` de **serviço somente-leitura**
  (papel `viewer` ou menor escopo equivalente, definido na Fase 5). Nunca
  token de `admin`, nunca em Git/log/bundle; rotação conjunta com a Fase 9.
- O backend é a fronteira: mesmo com o token vazado, só há GETs de leitura.
- Transporte inicial: **stdio local** (processo filho do cliente, ex.:
  OpenCode). HTTP/SSE remoto só com TLS + auth própria, em decisão da Fase 1/9.

## Configuração

```bash
cp .env.example .env   # ou exporte no ambiente do cliente MCP
# NOC_API_BASE_URL=http://localhost:3000   (backend NestJS)
# NOC_API_TOKEN=<token viewer somente-leitura>
# NOC_API_TIMEOUT_MS=15000
```

## Build / execução

```bash
# Na raiz do monorepo (workspace pnpm):
pnpm install
pnpm --filter @noc/mcp-server typecheck
pnpm --filter @noc/mcp-server build   # gera dist/index.js
pnpm --filter @noc/mcp-server start   # stdio (uso normal e via opencode.json)
pnpm --filter @noc/mcp-server dev     # tsx, para desenvolvimento
```

Registro no OpenCode: entrada `noc` em `opencode.json` (raiz do projeto,
`mcp.servers.noc`), comando `node apps/mcp-server/dist/index.js` e env via
`{env:NOC_API_BASE_URL}` / `{env:NOC_API_TOKEN}`. Requer o build prévio.

## Estado atual

Scaffold funcional contra a API da SPEC-03; depende do backend das Fases
5–7 para dados reais (antes disso, `noc_health_status` e demais tools
retornam erro de conexão tratável, sem crash do servidor).
