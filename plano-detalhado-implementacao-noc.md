# Plano Detalhado de Implementação — Plataforma NOC

**Base:** `specs/especificacao.md` + `docs/modelos/modelos.md` (SPEC-01…12) + `specs/seguranca.md` (20 controles) + `specs/build-orchestrator.md` / `validator.md` / `optimizer.md`
**Status:** proposta para aprovação na Fase 1 — nenhum serviço existente alterado até o inventário (Fase 0)

## 1. Objetivo e premissas inegociáveis

Plataforma centralizada sobre **Digifort 7.4.1**: servidores que atendem **800 câmeras** + **1 servidor Digifort dedicado às centrais de alarmes**, mais rede, **SIGMON, SICAV e SIGAV**. Consolida eventos/incidentes, com UI operacional e Grafana técnico.

1. **Zabbix é a fonte principal** de monitoramento. Prometheus só para `/metrics` de aplicações. Série temporal de alta frequência **não** vai para o PostgreSQL do NOC (só estado consolidado/eventos/incidentes).
2. **Não se presume coleta direta câmera-a-câmera pelo NOC.** Cobertura de câmeras/centrais depende do que o Digifort expõe (API/SDK, eventos HTTP/Global Events — ver §8). Homologar câmeras e alarmes **separadamente**.
3. **SIGAV é fonte dos seus cadastros.** Integração só por API/webhook autenticado — nunca acesso direto ao banco SIGAV.
4. **Nenhuma ação corretiva automática** em RAID/disco; scripts SMART/RAID somente-leitura. Nenhuma alteração em serviço existente sem inventário + rollback.
5. Implantação **incremental por fases com gate** (§6): não avançar sem critério cumprido ou exceção formal da operação.

## 2. Stack recomendada (decisões fechadas neste plano)

> Versões exatas são **pinadas na Fase 1** (nunca `latest` em produção) e registradas em lockfile/compose. Referências das specs: Node 20 LTS / NestJS 10+ — atualizar para o LTS vigente homologado na Fase 1.

| Camada | Escolha | Por quê | Alternativa descartada / quando rever |
|---|---|---|---|
| SO / runtime | Ubuntu Server + Docker Compose v2 | Já previsto nas specs; host único simples de operar | Kubernetes: custo operacional injustificado p/ 1 host |
| Borda | nginx, único a publicar 80/443, TLS 1.2+, HSTS | Único entrypoint, redes segregadas SPEC-01 | Traefik/Caddy: só se equipe já dominar |
| Monitoramento | **Zabbix Server/Web + Agent 2**, SNMPv3 (v2c só VLAN+ACL), ICMP; **Blackbox Exporter** (HTTP/TCP/DNS/ICMP) | Agente Windows/Linux, templates e triggers maduros p/ servidores/switches/links | Prometheus como principal: duplicaria coleta sem benefício (spec §3.1) |
| Métricas app | **Prometheus restrito** (backend `/metrics`, blackbox probe) retenção curta | Só onde Zabbix não enxerga bem | Expandir só com caso concreto aprovado |
| Visualização técnica | **Grafana** + plugin `alexanderzobnin-zabbix-datasource`, dashboards provisionados em Git | Histórico/gráficos sem reinventar | — |
| Banco NOC | **PostgreSQL próprio** (instância/credencial separada do Zabbix), UUID, TIMESTAMPTZ/UTC, `pgcrypto`/`pg_trgm` | Transacional p/ incidentes/auditoria; idempotência via `UNIQUE(source_id, external_id)` | Manter séries temporais aqui: proibido |
| Banco Zabbix | **PostgreSQL dedicado separado** | Isolamento de credencial/carga (SPEC-01/02) | Compartilhar com NOC: proibido |
| Banco Grafana | **SQLite em volume** na 1ª versão (instância única) | Evita um 3º Postgres sem necessidade; dashboards em provisioning versionado | Migrar p/ Postgres dedicado só se houver HA/multi-instância |
| Filas/cache | **Redis + BullMQ** (adotado como obrigatório, não opcional) | Retentativas/DLQ SIGAV e notificações, rate-limit/lockout, cache de resolução SIGAV 5 min, dedup | Sem Redis, retry/DLQ e bloqueio de login viram improviso |
| Backend | **NestJS + TypeScript strict** (adapter padrão), Node LTS vigente | Módulos/guards/interceptors casam com SPEC-08; OpenAPI gerado | Fastify: só se carga exigir (medir antes) |
| ORM | **Prisma** (decisão D1) + migrações versionadas; SQL cru via `$executeRaw` só onde Prisma não cobre (partições, `INET/MACADDR`, housekeeping) | Tipagem fim-a-fim + migração; SPEC-08 já o prefere | TypeORM: runtime reflections, DX de migração pior p/ este schema relacional simples |
| Validação/erros | `class-validator` + `ValidationPipe whitelist`, erro padronizado SPEC-03 §3.9, paginação 50/máx 200, rate-limit 120/min usuário | Contrato estável e testável | — |
| Auth | JWT **RS256** access 15 min (cookie httpOnly+Secure+SameSite) + refresh 7d com rotação/revogação; senhas **argon2id**; chaves em `/run/secrets`; MFA TOTP opcional p/ admin; lockout 5 falhas/15 min (Redis) | SPEC-03/08/09; refresh em cookie, nunca localStorage | HS256/simples: menor esforço, mas chave simétrica em todo serviço amplia blast-radius |
| Logs/auditoria | `pino` JSON + `X-Request-Id`, interceptor de auditoria em toda mutação → `audit_logs`; logs sem segredo/PII | Rastreabilidade e gate de segurança | `console.log`: proibido em produção |
| Resiliência integração | Timeout 15 s, circuit-breaker (`opossum`) p/ SIGAV, retry exponencial + DLQ (§7) | Falha externa não derruba ingestão | Retry infinito: proibido |
| Frontend | **Next.js App Router + TypeScript strict**, Tailwind + shadcn/ui, server components p/ leitura; `@tanstack/react-query` p/ cache/polling de estado do servidor; **SSE** p/ painéis (unidirecional — §2.1) | SPEC-07; SSE dispensa gerenciar WebSocket no nginx e reconexão bidirecional | WebSockets a operadores: rever só se surgir tempo-real bidirecional real |
| Testes/qualidade | Jest+Supertest (backend/API), Vitest (unit), **Playwright** (fluxos de operador), Lighthouse como meta de homologação; gates de `build-orchestrator.md` (zero crítico, build <180 s) | E2E cobre SPEC-12 itens 6–9 | Cobertura numérica vira meta após protótipo, não gate inicial cego |
| CI (quando houver Git) | lint → typecheck → testes → `gitleaks`/audit dependências → build imagens pinadas; pipeline `validate → optimize → build` | Traz `validator/optimizer.md` p/ prática | — |

### 2.1 Decisões de harmonização (D1–D9)

| # | Pendência | Decisão adotada |
|---|---|---|
| D1 | ORM Prisma × TypeORM | **Prisma** |
| D2 | Redis/Prometheus necessários? | **Redis sim (obrigatório); Prometheus restrito** |
| D3 | Banco do Grafana | **SQLite em volume**; provisionamento em Git |
| D4 | Tempo real | **SSE único** (`/stream/panels/*`); WebSocket fora do MVP |
| D5 | Contrato SIGAV | 1ª vez `202 {received:true}`; duplicado `200 {duplicated:true}`; transitório (5xx/timeout) retry 2/4/8/16/32 s (máx. 5) → DLQ `dlq:sigav` + alerta; 4xx sem retry. Assinatura HMAC-SHA256 + timestamp, janela 5 min anti-replay |
| D6 | Readiness | `/health/live` só processo; `/health/ready` **falha só com Postgres/Redis** (obrigatórios); Zabbix/SIGAV aparecem como `degraded` no corpo, sem derrubar readiness |
| D7 | Canal de notificação | Interface por canal; MVP = **webhook genérico + e-mail SMTP**; Teams/Slack/Telegram só após escolha da operação na Fase 1 |
| D8 | `equipment.external_ref` único × multi-fonte | **Não reutilizar sem prefixo**: gravar prefixado por fonte (`zabbix:10084`, `sigav:…`, `digifort:…`); avaliar tabela `equipment_external_refs(source, external_id)` na Fase 1 se uma câmera tiver refs em 2 fontes ao mesmo tempo |
| D9 | Monorepo × 2 repos | **Monorepo pnpm** (`apps/web`, `apps/api`, `packages/contracts` p/ tipos/OpenAPI) — 1 lockfile, contrato compartilhado; deploy continua 2 imagens |

## 3. Arquitetura alvo

```text
Câmeras (800) ─┐
Centrais alarmes ┼─> Servidores Digifort 7.4.1 ─┬─ host/serviço/portas ─> Zabbix Agent/SNMP/ICMP
               │    (+ servidor Digifort alarmes) └─ API/SDK ou Global Events (a homologar, §8)
Rede/switches/links/SGBDs ─> SNMP/ICMP ───────────┘
                                                        │ Zabbix webhook
        SIGMON/SICAV: API/webhook ou só check Blackbox ┤  (source=zabbix, externalId=eventid)
        SIGAV: webhook HMAC ───────────────────────────┤
                                                        ▼
                     NestJS API /api/v1 ── Prisma ──> PostgreSQL NOC
                       │  ├─ Redis+BullMQ ─> notificações, retry/DLQ, jobs Digifort (poll se API for pull)
                       │  └─ ingestão idempotente → dedup (janela 5 min) → incidentes P1–P4
                       ├─ SSE ─> Next.js (operador)
                       └─ /metrics ─> Prometheus (restrito)
     Grafana ── Zabbix datasource + Postgres NOC (read-only) + Prometheus
     nginx (único 80/443) ─> frontend | /api ─> backend | /grafana, /zabbix só via regra de acesso
```

Redes Docker (SPEC-01): `noc-edge` (nginx, frontend), `noc-app` (backend, postgres, redis), `noc-mon` (zabbix, grafana, prometheus, blackbox, backend), `noc-agents` (coleta). **Nenhum banco/Redis/Zabbix Server publica porta no host.**

## 4. Estrutura de repositório e de implantação

```text
noc/
├── apps/api/            # NestJS (SPEC-08)          ├── infra/compose/     # SPEC-01, /opt/noc em prod.
├── apps/web/            # Next.js (SPEC-07)         ├── infra/config/      # nginx, zabbix, grafana/provisioning, prometheus, blackbox
├── apps/mcp-server/     # MCP somente-leitura p/ agente AI (§7.1, trilha paralela)
└── packages/contracts/  # DTOs OpenAPI compartilhados
/opt/noc/{compose,config,data/{noc-postgres,zabbix-db,grafana,prometheus,redis},logs,backups,secrets(0700)} + .env(0600, fora do Git)
```

## 5. Escopo funcional mínimo por entrega

- **Dados (SPEC-02):** DDL como está em `modelos.md` 2.1 + retenção 2.3 (eventos 90d, logs integração 60d, incidentes/auditoria 24m, housekeeping diário). Particionamento mensal de `monitoring_events`/`integration_logs` desde o início se volume da Fase 0 indicar.
- **API (SPEC-03):** auth, equipment (+status/events), incidents (máquina `open→acknowledged→in_progress→resolved→closed`, toda transição em histórico+auditoria), events/ingest idempotente, panels, integrations(SIGAV webhook), maintenance, users/roles, audit-logs. OpenAPI 3.1 em `/api/docs` (acesso restrito).
- **Regras de domínio (SPEC-08 §8.3):** dedup por `dedup_key`, agrupamento 60 s mesmo equipamento/categoria, dependência pai-offline suprime P1 do filho, flapping = 2 ciclos p/ P1, supressão em manutenção sem apagar o evento.
- **Frontend (SPEC-07):** login/RBAC, dashboard, equipamentos (lista server-side + detalhe/histórico), fila/detalhe de incidentes com timeline, manutenção/admin, badge "dados desatualizados" (>60 s ou >3× refresh).
- **Monitoramento (SPEC-05):** grupos/templates da §5.1–5.2, UserParameters **somente-leitura** (§5.3), links com 2+ destinos, templates de câmera/DVR só no nível que o Digifort homologar.
- **Grafana (SPEC-06):** 8 dashboards provisionados, variáveis `$location/$group/$severity`, refresh automático (30 s tempo real / 60 s técnicos).
- **Self-monitoring (SPEC-10):** template `NOC/Self` + **check externo independente** (outro host/serviço) — alerta da própria plataforma em ≤2 min.

## 6. Roadmap por fases (gates, não datas)

Estimativa em **sprints de 1–2 sem** para 1 dev + apoio ops; paralelismo entre trilhas A/B/C (§7). Recalibrar após Fase 0.

| Fase | Entregas-chave | Gate p/ avançar | Specs |
|---|---|---|---|
| **0 Descoberta** (1 sprint) | Inventário host (comandos `especificacao §14` + Anexo A de modelos: CPU/RAM/discos/SMART/RAID, `docker ps`, portas, serviços), topologia/VLAN/ACL, mapa câmeras↔servidores Digifort e centrais↔servidor de alarmes, matriz SIGMON/SICAV/SIGAV (dono+interface), volume/retenção, RPO/RTO, domínio/TLS | Inventário revisado; **nada alterado**; dimensionamento sai do preliminar 8vCPU/16GB ou é confirmado | — |
| **1 Desenho/decisões** (1 sprint, sobrepõe fim da 0) | D1–D9 aprovados, versões pinadas, ambientes/DNS/CA interna, severidade/escalonamento, contratos SIGAV/Digifort/SIGMON/SICAV ou pendências com dono, ADR curto por decisão | Operação aprova; contratos de integração disponíveis ou bloqueios nomeados | 01, 02, 09 |
| **2 Base coleta** (1–2 sprints) | Compose + redes, Zabbix+DB dedicado, Grafana (SQLite), Blackbox, nginx; hosts-piloto agente/SNMP/ICMP | Piloto confiável; `ss -lntup` só nginx; `.env` 0600 | 01, 05 |
| **3 Infra** (2 sprints, ∥ app) | Templates Linux/Windows/switch/disco-RAID/link/DB (§5.2); scripts `noc-mdadm/smart/raid-hw` read-only revisados | Triggers validados em teste; falsos-positivos ajustados; teste RAID degradado em VM **sem ação corretiva** | 05 |
| **4 Digifort câmeras × alarmes** (2–3 sprints, ∥ app, depende Fase 1) | Homologação separada: saúde host/serviço; câmeras = estado/canais/gravação **se** API expuser; alarmes = fluxo/estado de eventos das centrais; limites de consulta; fallback Zabbix/Blackbox aprovado | Amostra representativa das 800 + 1 fluxo de alarme provados; falha de servidor distinguível de falha de câmera/central; sem interface não-homologada em prod. | 05 |
| **5 App — dados/API** (2–3 sprints) | Migrações Prisma,SPEC-02 íntegra; API v1, auth/RBAC, ingestão idempotente, dedup/transições, health, logs pino, `/metrics`, circuit-breaker | OpenAPI publicado; duplicada segura; autorização 4 papéis testada | 02, 03, 08 |
| **6 App — interface** (2–3 sprints, ∥ 3–4) | Telas do §5, SSE, badge stale | Fluxos por papel OK | 07 |
| **7 Integrações+notif.** (2 sprints; SIGAV pode começar na 5) | SIGAV webhook HMAC+202/200+retry/DLQ (§2.1 D5); SIGMON/SICAV conforme matriz Fase 0/1 — **não inventar contrato**; Zabbix webhook→ingest; notificações webhook/email c/ BullMQ (3 tentativas 5s/30s/2m) | Cada evento acordado chega 1×; falha transitória retenta; persistente rastreável em `integration_logs` | 04, 08 |
| **8 Dashboards/self** (1 sprint, ∥ 6–7) | 8 dashboards Grafana provisionados; template Self + fonte externa | Coerência Zabbix↔Grafana↔NOC; alerta self ≤2 min testado derrubando backend | 06, 10 |
| **9 Segurança/backup/homolog.** (2 sprints) | 20 controles de `seguranca.md` com evidência (status/severidade); scan portas/deps/secrets em bundle/logs; `pg_dump` diário criptografado externo (retenção 30d), configs .env criptografado semanal, **ensaio de restauração isolado**; matriz SPEC-12 (12 testes) | Restauração funcional; exceções aceitas formalmente; nenhum secret/porta indevida | 09, 12 |
| **10 Produção/operação** (1 sprint + hypercare) | Janela controlada, runbooks (start/stop, update, backup/restore, rotação, diagnóstico, rollback por fase — SPEC-11 §11.2), treinamento operadores, aceite formal | Operação aceita; escalonamento e donos nomeados | 11, 12 |

Ordem crítica: `0→1→2→(3∥5∥6)→4→7→8→9→10`. API pode nascer com ingestão mockada de Zabbix na Fase 5, mas **ativação integrada em produção só após piloto de coleta (Fase 2) + homolog Digifort (Fase 4)**.

## 7. Trilhas de trabalho

- **A Infra/monitoramento:** Fases 0–4, 8 (Zabbix, templates, Digifort host).
- **B Aplicação:** Fases 5–6 (backend→frontend, contrato OpenAPI primeiro).
- **C Integrações:** Fases 1,4,7 (Digifort API/Global Events, SIGAV, SIGMON, SICAV, notificações) — é a trilha de **maior risco externo**: começa com questionário na Fase 0, não na 7.
- **D Agente AI/MCP (paralela):** servidor MCP somente-leitura (§7.1) — scaffold já criado em `apps/mcp-server/`, dados reais a partir da Fase 5.

### 7.1 Trilha D — Servidor MCP do NOC para agente de AI (somente-leitura)

decisão: agente AI **consulta**, nunca executa ação operacional. Sem tool de escrita (nada de ack/resolve), sem acesso direto ao PostgreSQL/Zabbix — todo acesso passa pela API `/api/v1` auditável (SPEC-03).

| Item | Decisão |
|---|---|
| Servidor | `apps/mcp-server/` — TypeScript, `@modelcontextprotocol/server` v2 + `zod/v4`, transporte **stdio local** (processo filho do cliente, ex.: OpenCode; registrado como MCP `noc` no `opencode.json` da raiz) |
| Tools (7, todas `readOnlyHint`) | `noc_health_status` (`GET /health/ready`), `noc_list_incidents`, `noc_get_incident`, `noc_list_equipment`, `noc_get_equipment_status`, `noc_list_recent_events`, `noc_get_overview_metrics` — endpoints da SPEC-03 §3.3–3.6 |
| Credencial | `NOC_API_TOKEN` de serviço **somente-leitura** (papel `viewer`, menor escopo possível; backend da Fase 5 deve restringir esse token a GETs de leitura). Fora de Git/log; rotação na Fase 9 |
| Resiliência | Se a API estiver fora do ar, cada tool retorna `isError` tratável ao agente — o servidor MCP **não crasha** no startup; timeout por chamada `NOC_API_TIMEOUT_MS` (15 s, alinhado à SPEC-08) |
| Uso pretendido | Resumo de plantão, triagem de P1/P2 ("o que caiu, desde quando, eventos relacionados"), correlação equipamento↔incidentes↔links antes de abrir chamado |
| Fora de escopo v1 | Qualquer escrita/ack, controle de Digifort/SIGAV, transporte HTTP remoto (só com TLS+auth própria, decisão Fase 1/9), acesso a métricas brutas do Zabbix (usar Grafana/API consolidada) |
| Dependência | Contratos da API nascem na Fase 5 e são validados operacionalmente nas Fases 7–8; o scaffold funciona hoje contra endpoints mockados da SPEC-03 (smoke stdio: initialize + tools/list + 3 calls, só GET, Bearer correto) |
| Gate de segurança | Fase 9 inclui revisão do MCP nos 20 controles (secrets, menor privilégio, transporte do token, logs sem credencial) |

**Agente local offline (cérebro no próprio servidor):** o LLM roda **dentro do host do SISNOC via Ollama**, na rede Docker `noc-ai` **internal** (sem NAT/egress), com `OLLAMA_NO_CLOUD=true`, porta só em loopback e modelo customizado `sisnoc-noc` (`qwen3:8b`, temp 0.2, ctx 8192) — detalhamento completo, provisionamento (janela com internet ou air-gap por mídia), dimensionamento por hardware e critérios de aceite offline em **`agente-local-ollama.md`**; artefatos prontos em `infra/compose/docker-compose.ollama.yml` e `infra/config/ollama/Modelfile.sisnoc`. O agente só fala com o NOC pelas tools MCP acima; sem ele, a operação segue pela UI/Grafana.

## 8. Integrações — o que validar antes de codar

| Sistema | Caminho preferido | Validar na Fase 0/1 | Fallback honesto |
|---|---|---|---|
| Digifort câmeras | Zabbix (host/serviços/portas) + API/SDK ou Global Events HTTP p/ estado por câmera | Manual SDK do build 7.4.1 instalado, licença/edição, auth, comandos de leitura, limites de polling, portas habilitadas | Só saúde de servidor/serviço — **não prometer estado por câmera** |
| Digifort alarmes | Idem, no **servidor dedicado**, fluxo de eventos das centrais | Mesmo checklist, separado das câmeras | Check de conectividade/serviço apenas |
| SIGAV | Webhook HMAC (in) + REST Bearer (out) §SPEC-04 | Eventos/tipos (`camera.offline`…), cadastros, versão de contrato, segredo de teste | NOC só consome status consolidado; sem envio NOC→SIGAV |
| SIGMON / SICAV | A definir pela matriz: API, webhook, `/metrics` ou só Blackbox | Dono técnico, interface real existente, credencial de teste | Monitorar disponibilidade — **sem inventar endpoint** |

## 9. Segurança, backup e operação (transversal, gate na Fase 9)

- RBAC `admin/operator/viewer` **no backend**. Auditor em cada mutação. SNMPv3; secrets em `/opt/noc/secrets`/`.env` 0600, fora de Git/imagem/log; rotação semestral documentada.
- Headers/CSP/cookies/CORS restrito/rate-limit conforme 20 controles — evidência por controle, `NÃO VERIFICADO` é resultado válido (não declarar conformidade sem prova).
- Backup: `pg_dump` NOC+Zabbix diário 02:00, cópia **externa criptografada**, retenção 30d; configs semanal; restauração testada mensal (proposta inicial: **RPO ≤24 h, RTO ≤4 h** — confirmar na Fase 0/1).
- Pipeline `validate → optimize → build`: crítica interrompe tudo, alta interrompe o estágio (`build-orchestrator`), auditoria em paralelo a lint.
- Rollback por fase: compose anterior pinado + dump pré-mudança; nunca `docker compose down -v` em produção.

## 10. Critério de pronto (Definição de Done)

Sistema pronto **somente** com: 12 cenários SPEC-12 evidenciados • cobertura Digifort câmeras e alarmes homologada • SIGMON/SICAV/SIGAV cobertos conforme interfaces **reais acordadas** • ingestão idempotente provada • 4 papéis validados • restauração comprovada em ambiente isolado • self-monitoring por fonte independente • nenhuma porta/secret indevido • runbooks + aceite formal da operação.

## 11. Riscos principais

| Risco | Mitigação neste plano |
|---|---|
| API Digifort indisponível/limitada na licença | Fase 4 homologa antes de prometer; fallback = saúde servidor; dono = pedir manual SDK na Fase 0 |
| Contratos SIGAV/SIGMON/SICAV inexistentes | Trilha C questionário na Fase 0; matriz por sistema com "só disponibilidade" como resultado legítimo |
| Host atual sem SSD/porta livre/contenção | Bloqueio explícito: Fase 0 mede; HD mecânico proibido p/ bancos em produção |
| Flood de eventos das 800 câmeras | Dedup+agrupamento+janela flapping, retenção §5, paginação; dimensionar Zabbix na Fase 0 (NVPS) antes de cadastrar tudo |
| Falso P1 de link/câmera | 2+ destinos, 2–3 ciclos, dependência pai-offline |
| Crescimento de `monitoring_events/audit_logs` | Partição mensal + housekeeping desde a Fase 5 |

## 12. Próximos passos imediatos (sem escrever código de produção)

1. **Fase 0:** rodar inventário do Anexo A (`lscpu`, `free -h`, `lsblk`, `df -hT`, `docker ps -a`, `ss -lntup`, `mdadm`, `smartctl --scan`) no host-alvo e salvar em `inventario-<data>.txt`. Não alterar nada.
2. **Questionários paralelos:** Digifort (manual SDK 7.4.1 + licença + amostra de câmeras/centrais), SIGAV (contrato/tipos/segredo teste), SIGMON e SICAV (interface/dono).
3. **Aprovar D1–D9** (§2.1) e RPO/RTO na Fase 1. **Fase 5 (núcleo) implementada e validada** (2026-12-23, smoke `scripts/smoke_api.py` 21/21): migrations SPEC-02 aplicadas, auth argon2id+JWT RS256 com refresh/rotação/revogação Redis, RBAC backend, ingestão idempotente com dedup (5 min), transições de incidentes com histórico+auditoria, painéis/métricas reais, health com checks reais. Compose de produção só na Fase 2, após inventário.
4. **Trilha D (paralela, já iniciada):** `apps/mcp-server` criado e registrado no `opencode.json` (`noc`). Na Fase 5, emitir o `NOC_API_TOKEN` viewer e validar as 7 tools contra a API real; nenhuma tool de escrita será adicionada sem nova decisão formal (§7.1).
5. **Kit de rastreamento de hosts pronto** (2026-12-23, sem executar varredura real): `scripts/inventario-host.sh`, `scripts/descobrir_hosts.py` (CIDR autorizado), `scripts/validar_hosts.py` + `scripts/importar_hosts.py` (dry-run padrão, idempotente), templates Zabbix 7.0 em `infra/config/zabbix/templates/` (**10/10 importados e validados num Zabbix 7.0 descartável**); fluxo completo no `README.md`. Falta apenas: autorizar os CIDRs, preencher `hosts.csv` com os dados reais da Fase 0 e aplicar.
6. **Agente de IA local (Ollama) homologado em VM de teste** (2026-12-23): VM Ubuntu/KVM com Ollama + modelo custom, tool-calling no formato da API validado, isolamento provado (kernel distinto, Docker do host ilesos) — detalhes em `agente-local-ollama.md` §10; próximo: repetir com `qwen3:8b` no servidor real.
