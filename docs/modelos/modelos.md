Especificações de Implementação — Plataforma NOC
Documento derivado da especificacao_tecnica_noc.md (v1.0). Organizado em 12 especificações executáveis, cada uma com artefatos, contratos e critérios de aceite próprios. Deve ser lido em conjunto com o documento original.

SPEC-01 — Arquitetura e Infraestrutura (Docker Compose)
1.1. Redes Docker
Rede	Finalidade	Serviços conectados
noc-edge	Borda, exposta apenas ao proxy reverso	nginx, noc-frontend
noc-app	Comunicação interna da aplicação	noc-backend, noc-postgres, noc-redis, noc-frontend
noc-mon	Comunicação do stack de monitoramento	zabbix-server, zabbix-web, zabbix-db, grafana, prometheus, blackbox, noc-backend
noc-agents	Coleta de agentes/SNMP	zabbix-server, noc-backend, hosts externos via rota
Regra: nenhum serviço de banco (PostgreSQL), Redis, Prometheus ou Zabbix Server publica portas no host. Apenas nginx publica 80/443.

1.2. Estrutura de diretórios (fixa)
text
/opt/noc/
├── compose/
│   ├── docker-compose.yml
│   └── docker-compose.override.yml      # ajustes por ambiente
├── config/
│   ├── nginx/nginx.conf
│   ├── zabbix/{zabbix_server.conf,zabbix_web.conf}
│   ├── grafana/{grafana.ini,provisioning/}
│   ├── prometheus/prometheus.yml
│   └── blackbox/blackbox.yml
├── data/
│   ├── noc-postgres/
│   ├── zabbix-db/
│   ├── grafana/
│   ├── prometheus/
│   └── redis/
├── logs/
├── backups/
├── secrets/                              # permissão 0700, root
└── .env                                  # permissão 0600
1.3. Variáveis de ambiente obrigatórias (.env)
dotenv
# ---- Aplicação NOC ----
NOC_APP_ENV=production
NOC_PUBLIC_URL=https://noc.exemplo.local
NOC_SESSION_SECRET=<32+ bytes random>
NOC_JWT_PRIVATE_KEY_PATH=/run/secrets/jwt_private.pem
NOC_JWT_PUBLIC_KEY_PATH=/run/secrets/jwt_public.pem
NOC_JWT_ACCESS_TTL=900
NOC_JWT_REFRESH_TTL=604800

# ---- Postgres NOC ----
NOC_PG_HOST=noc-postgres
NOC_PG_PORT=5432
NOC_PG_DB=noc
NOC_PG_USER=noc_app
NOC_PG_PASSWORD=<random>
NOC_PG_ADMIN_USER=noc_admin
NOC_PG_ADMIN_PASSWORD=<random>

# ---- Redis ----
NOC_REDIS_URL=redis://noc-redis:6379/0

# ---- Zabbix ----
ZBX_DB_HOST=zabbix-db
ZBX_DB_NAME=zabbix
ZBX_DB_USER=zabbix
ZBX_DB_PASSWORD=<random>
ZBX_SERVER_NAME=NOC-ZBX
ZBX_API_URL=http://zabbix-web/api_jsonrpc.php
ZBX_API_USER=svc-noc-api
ZBX_API_PASSWORD=<random>

# ---- Grafana ----
GF_SECURITY_ADMIN_USER=admin
GF_SECURITY_ADMIN_PASSWORD=<random>
GF_DATABASE_HOST=grafana-db              # se externalizar; ou SQLite no volume

# ---- Prometheus / Blackbox ----
PROM_RETENTION=30d
BLACKBOX_LISTEN=:9115

# ---- Integração SIGAV ----
SIGAV_BASE_URL=https://sigav.exemplo.local
SIGAV_API_TOKEN=<random>
SIGAV_WEBHOOK_SECRET=<random>
SIGAV_TIMEOUT_MS=10000
SIGAV_RETRY_MAX=5
SIGAV_RETRY_BACKOFF_MS=2000
1.4. Recursos e limites (referência inicial)
Serviço	CPU limit	Mem limit	Observação
noc-backend	1.0	1 GB	Escala horizontal possível
noc-frontend	0.5	512 MB	
noc-postgres	2.0	2 GB	shared_buffers=512MB
noc-redis	0.5	512 MB	maxmemory 384mb
zabbix-server	2.0	2 GB	Ajustar após carga real
zabbix-db	2.0	2 GB	Banco separado do NOC
grafana	1.0	1 GB	
prometheus	1.0	1 GB	
blackbox	0.25	256 MB	
nginx	0.5	256 MB	
1.5. Critérios de aceite (SPEC-01)
docker compose config sem erros.

Nenhum serviço além do nginx expõe porta no host (ss -lntup).

noc-postgres e zabbix-db em instâncias/credenciais distintas.

.env com permissão 0600, fora do controle de versão.

Volumes persistentes mapeados em /opt/noc/data/*.

SPEC-02 — Modelo de Dados (PostgreSQL)
2.1. DDL base
sql
-- Extensões
CREATE EXTENSION IF NOT EXISTS "pgcrypto";     -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pg_trgm";      -- busca textual

-- Enums
CREATE TYPE severity AS ENUM ('P1','P2','P3','P4');
CREATE TYPE incident_status AS ENUM ('open','acknowledged','in_progress','resolved','closed');
CREATE TYPE equipment_status AS ENUM ('unknown','online','offline','degraded','maintenance');
CREATE TYPE event_origin AS ENUM ('zabbix','prometheus','blackbox','sigav','manual','api');

-- users / roles
CREATE TABLE roles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,           -- admin, operator, viewer, tv
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      TEXT NOT NULL UNIQUE,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,                -- argon2id
  full_name     TEXT,
  role_id       UUID NOT NULL REFERENCES roles(id),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- locations / equipment
CREATE TABLE locations (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name      TEXT NOT NULL,
  code      TEXT UNIQUE,
  parent_id UUID REFERENCES locations(id),
  address   TEXT,
  timezone  TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE equipment_types (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name      TEXT NOT NULL UNIQUE,             -- server, camera, dvr, switch, link, db, service
  category  TEXT                              -- infra, security, network, app
);

CREATE TABLE equipment_groups (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name      TEXT NOT NULL UNIQUE,
  parent_id UUID REFERENCES equipment_groups(id)
);

CREATE TABLE equipment (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  hostname      TEXT,
  ip_address    INET,
  type_id       UUID NOT NULL REFERENCES equipment_types(id),
  location_id   UUID REFERENCES locations(id),
  group_id      UUID REFERENCES equipment_groups(id),
  external_ref  TEXT,                          -- id no SIGAV / Zabbix hostid
  status        equipment_status NOT NULL DEFAULT 'unknown',
  status_since  TIMESTAMPTZ,
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_equipment_type     ON equipment(type_id);
CREATE INDEX idx_equipment_location ON equipment(location_id);
CREATE INDEX idx_equipment_status   ON equipment(status);
CREATE INDEX idx_equipment_extref   ON equipment(external_ref);

CREATE TABLE interfaces (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id  UUID NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,                 -- eth0, Gi0/1...
  mac           MACADDR,
  speed_mbps    INTEGER,
  if_index      INTEGER,                       -- SNMP ifIndex
  admin_status  TEXT,
  oper_status   TEXT,
  UNIQUE (equipment_id, name)
);

-- Fontes e estados
CREATE TABLE monitoring_sources (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL UNIQUE,             -- zabbix, prometheus, blackbox, sigav
  kind       TEXT NOT NULL,                    -- pull, push, webhook
  endpoint   TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  config     JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE monitoring_status (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id  UUID NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  source_id     UUID NOT NULL REFERENCES monitoring_sources(id),
  metric        TEXT NOT NULL,                 -- cpu_pct, mem_pct, icmp_alive...
  value_num     NUMERIC,
  value_text    TEXT,
  unit          TEXT,
  severity      severity,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (equipment_id, source_id, metric)
);
CREATE INDEX idx_monstatus_metric ON monitoring_status(metric);
CREATE INDEX idx_monstatus_sev    ON monitoring_status(severity);

-- Eventos
CREATE TABLE monitoring_events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id      UUID NOT NULL REFERENCES monitoring_sources(id),
  equipment_id   UUID REFERENCES equipment(id),
  external_id    TEXT NOT NULL,               -- idempotência: (source_id, external_id)
  event_time     TIMESTAMPTZ NOT NULL,
  received_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  severity       severity NOT NULL,
  category       TEXT,                        -- availability, performance, security...
  title          TEXT NOT NULL,
  description    TEXT,
  payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  dedup_key      TEXT,                        -- hash p/ deduplicação
  processed      BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (source_id, external_id)
);
CREATE INDEX idx_events_time     ON monitoring_events(event_time DESC);
CREATE INDEX idx_events_severity ON monitoring_events(severity);
CREATE INDEX idx_events_equip    ON monitoring_events(equipment_id);
CREATE INDEX idx_events_dedup    ON monitoring_events(dedup_key) WHERE dedup_key IS NOT NULL;

-- Incidentes
CREATE TABLE incidents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          TEXT NOT NULL,
  description    TEXT,
  severity       severity NOT NULL,
  status         incident_status NOT NULL DEFAULT 'open',
  equipment_id   UUID REFERENCES equipment(id),
  location_id    UUID REFERENCES locations(id),
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID REFERENCES users(id),
  resolved_at    TIMESTAMPTZ,
  resolved_by    UUID REFERENCES users(id),
  closed_at      TIMESTAMPTZ,
  dedup_key      TEXT UNIQUE,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_inc_status   ON incidents(status);
CREATE INDEX idx_inc_severity ON incidents(severity);
CREATE INDEX idx_inc_opened   ON incidents(opened_at DESC);

CREATE TABLE incident_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  action      TEXT NOT NULL,                   -- created, ack, status_change, comment, escalated
  actor_id    UUID REFERENCES users(id),
  actor_type  TEXT,                            -- user, system, integration
  old_value   JSONB,
  new_value   JSONB,
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE alarms (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID REFERENCES monitoring_events(id),
  incident_id UUID REFERENCES incidents(id),
  equipment_id UUID REFERENCES equipment(id),
  source_id   UUID NOT NULL REFERENCES monitoring_sources(id),
  severity    severity NOT NULL,
  message     TEXT NOT NULL,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cleared_at  TIMESTAMPTZ,
  ack_by      UUID REFERENCES users(id),
  ack_at      TIMESTAMPTZ
);

-- Manutenção
CREATE TABLE maintenance (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  description TEXT,
  equipment_id UUID REFERENCES equipment(id),
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  created_by  UUID REFERENCES users(id),
  suppress_alerts BOOLEAN NOT NULL DEFAULT true
);

-- Integrações
CREATE TABLE integrations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,            -- sigav, zabbix, prometheus
  kind        TEXT NOT NULL,
  base_url    TEXT,
  auth_type   TEXT,                            -- token, basic, oauth2, mtls
  credentials JSONB,                           -- criptografado em repouso (pgcrypto)
  is_active   BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE integration_logs (
  id            BIGSERIAL PRIMARY KEY,
  integration_id UUID NOT NULL REFERENCES integrations(id),
  direction     TEXT NOT NULL,                 -- inbound, outbound
  method        TEXT,
  endpoint      TEXT,
  request_id    TEXT,
  status_code   INTEGER,
  latency_ms    INTEGER,
  success       BOOLEAN NOT NULL,
  error_message TEXT,
  payload       JSONB,                         -- truncado; nunca segredos
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_intlogs_integ ON integration_logs(integration_id, created_at DESC);

-- Notificações
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES incidents(id),
  channel     TEXT NOT NULL,                   -- email, webhook, tv, teams
  recipient   TEXT,
  template    TEXT,
  payload     JSONB,
  status      TEXT NOT NULL DEFAULT 'pending', -- pending, sent, failed
  sent_at     TIMESTAMPTZ,
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auditoria
CREATE TABLE audit_logs (
  id         BIGSERIAL PRIMARY KEY,
  actor_id   UUID REFERENCES users(id),
  actor_ip   INET,
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  UUID,
  old_value  JSONB,
  new_value  JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_logs(entity, entity_id);
CREATE INDEX idx_audit_time   ON audit_logs(created_at DESC);
2.2. Regras de negócio no banco
Todas as datas em TIMESTAMPTZ (UTC).

monitoring_events tem UNIQUE (source_id, external_id) — garante idempotência.

incidents.dedup_key único quando preenchido — impede incidentes duplicados por mesma causa.

Soft delete via is_active/status; nunca DELETE físico em equipment e incidents.

Particionamento futuro: monitoring_events por mês (PARTITION BY RANGE (event_time)), integration_logs por mês.

2.3. Retenção (políticas iniciais)
Tabela	Retenção	Estratégia
monitoring_events	90 dias	Arquivar em cold storage; depois DELETE
monitoring_status	Estado atual (upsert)	Não histórico
incidents	24 meses	Nunca apagar; arquivar fechados
integration_logs	60 dias	Particionado; DROP PARTITION
audit_logs	24 meses	Arquivar em cold storage
notifications	6 meses	
Job de housekeeping diário (SQL ou pg_cron) executa as políticas.

2.4. Critérios de aceite (SPEC-02)
Migrações aplicadas via prisma migrate ou typeorm migration:run.

Índices criados; EXPLAIN em consultas de estado ativo usa índice.

Idempotência testada: reenvio do mesmo (source_id, external_id) não cria registro.

Retenção configurada e validada em ambiente de teste.

SPEC-03 — API REST (Backend NestJS)
3.1. Convenções
Base: /api/v1.

Autenticação: Authorization: Bearer <access_token> (JWT, RS256).

Refresh: POST /api/v1/auth/refresh.

Paginação: ?page=1&pageSize=50 (padrão 50, máx 200).

Ordenação: ?sort=created_at:desc.

Filtros: query params tipados, validados com class-validator.

Erros padronizados:

json
{ "error": { "code": "INCIDENT_NOT_FOUND", "message": "Incidente não encontrado.", "details": {} } }
Rate limit: 120 req/min por usuário; 600 req/min por token de serviço.

CORS: apenas NOC_PUBLIC_URL.

Versionamento por path (/v1, /v2).

3.2. Endpoints — Autenticação
Método	Rota	Descrição
POST	/auth/login	Usuário/senha → tokens
POST	/auth/refresh	Renova access token
POST	/auth/logout	Revoga refresh token
GET	/auth/me	Perfil do usuário autenticado
Payload de login:

json
{ "username": "operador1", "password": "..." }
Resposta:

json
{
  "accessToken": "...",
  "refreshToken": "...",
  "expiresIn": 900,
  "user": { "id": "...", "username": "operador1", "role": "operator" }
}
3.3. Endpoints — Equipamentos
Método	Rota	Descrição
GET	/equipment	Lista com filtros type, location, status, q
GET	/equipment/:id	Detalhe + status consolidado + últimas métricas
POST	/equipment	Cria (admin/operator)
PATCH	/equipment/:id	Atualiza
DELETE	/equipment/:id	Desativa (soft)
GET	/equipment/:id/status	Status consolidado (para painel)
GET	/equipment/:id/events	Histórico de eventos paginado
Exemplo GET /equipment?type=camera&status=offline:

json
{
  "items": [
    {
      "id": "9b1c...",
      "name": "CAM-ENTRADA-01",
      "type": "camera",
      "location": { "id": "...", "name": "Portaria" },
      "status": "offline",
      "statusSince": "2025-01-15T12:30:00Z",
      "lastMetrics": { "icmp_alive": 0, "rtsp_alive": 0 }
    }
  ],
  "page": 1,
  "pageSize": 50,
  "total": 1
}
3.4. Endpoints — Incidentes
Método	Rota	Descrição
GET	/incidents	Filtros status, severity, equipment, from, to
GET	/incidents/:id	Detalhe + histórico
POST	/incidents	Cria manualmente
POST	/incidents/:id/ack	Reconhece
POST	/incidents/:id/resolve	Resolve
POST	/incidents/:id/close	Encerra
POST	/incidents/:id/comments	Comentário
GET	/incidents/:id/history	Linha do tempo
Transição de estado (máquina):

text
open → acknowledged → in_progress → resolved → closed
     ↘ (ack direto) ↗
Regras:

resolve exige comentário opcional; registra resolved_by e resolved_at.

close só após resolved; exige comment.

Toda transição grava em incident_history e audit_logs.

3.5. Endpoints — Eventos e métricas
Método	Rota	Descrição
GET	/events	Filtros source, severity, equipment, from, to
POST	/events/ingest	Ingestão de evento (uso interno/integração)
GET	/metrics/overview	KPIs agregados para painel
Payload de ingestão:

json
{
  "source": "zabbix",
  "externalId": "zbx-12345",
  "eventTime": "2025-01-15T12:30:00Z",
  "severity": "P1",
  "category": "availability",
  "title": "Host indisponível",
  "description": "ICMP sem resposta por 3 ciclos",
  "equipmentExternalRef": "zbx-hostid-10084",
  "payload": { "triggerId": "12345", "hostId": "10084" }
}
Regras:

Se (source, externalId) já existe → 200 com { "duplicated": true }; não cria evento.

Se equipmentExternalRef não resolve para equipamento, cria incidente sem vínculo e marca payload.unresolved=true.

Validação de payload via JSON Schema.

3.6. Endpoints — Painéis
Método	Rota	Descrição
GET	/panels/tv	Snapshot para TV (cache 15s)
GET	/panels/infra	Snapshot infraestrutura
GET	/panels/security	Snapshot segurança
Resposta de /panels/tv:

json
{
  "generatedAt": "2025-01-15T12:31:00Z",
  "overallStatus": "degraded",
  "counts": {
    "equipmentOnline": 142,
    "equipmentOffline": 3,
    "p1Active": 1,
    "p2Active": 2
  },
  "links": [
    { "name": "Link A", "status": "online", "latencyMs": 12, "lossPct": 0.0 },
    { "name": "Link B", "status": "degraded", "latencyMs": 180, "lossPct": 3.2 }
  ],
  "recentIncidents": [
    { "id": "...", "severity": "P1", "title": "...", "openedAt": "..." }
  ]
}
3.7. Endpoints — Integração
Método	Rota	Descrição
POST	/integrations/sigav/webhook	Recebe evento do SIGAV (autenticado por SIGAV_WEBHOOK_SECRET)
GET	/integrations/logs	Consulta logs de integração
GET	/integrations	Lista integrações (admin)
3.8. Endpoints — Manutenção e usuários (admin)
Método	Rota
GET/POST/PATCH/DELETE	/maintenance
GET/POST/PATCH/DELETE	/users
GET/POST/PATCH/DELETE	/roles
GET	/audit-logs
3.9. Contratos de erro (padrão)
json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Dados inválidos.",
    "details": { "severity": "must be one of P1,P2,P3,P4" }
  }
}
Códigos: UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, VALIDATION_FAILED, CONFLICT, RATE_LIMITED, INTEGRATION_ERROR, INTERNAL.

3.10. Critérios de aceite (SPEC-03)
OpenAPI 3.1 gerado e publicado em /api/docs.

Todos os endpoints autenticados (exceto login/refresh/webhook com HMAC).

Idempotência em /events/ingest comprovada por teste.

Testes e2e (Jest + Supertest) cobrindo autenticação, incidentes e ingestão.

SPEC-04 — Integração SIGAV
4.1. Direção e mecanismo
SIGAV → NOC: webhook (recomendado) e/ou pull periódico de eventos.

NOC → SIGAV: REST autenticado (para consulta de cadastros: locais, equipamentos).

Nunca: acesso direto do NOC ao banco do SIGAV.

4.2. Autenticação
Outbound (NOC → SIGAV): Authorization: Bearer <SIGAV_API_TOKEN> + X-Request-Id (UUID) + X-Timestamp (ISO-8601). Token com escopo restrito a leitura de cadastros e envio de eventos.

Inbound (SIGAV → NOC): HMAC-SHA256 do corpo + timestamp, header X-Sigav-Signature, chave SIGAV_WEBHOOK_SECRET. Janela de 5 minutos; rejeitar fora da janela.

4.3. Contrato de evento (SIGAV → NOC)
json
{
  "eventId": "sigav-evt-20250115-0001",
  "occurredAt": "2025-01-15T12:30:00Z",
  "type": "camera.offline",
  "severity": "P2",
  "source": "sigav",
  "locationExternalId": "sigav-loc-42",
  "equipmentExternalId": "sigav-cam-8891",
  "title": "Câmera sem resposta",
  "description": "Última comunicação há 5 minutos.",
  "data": { "ip": "10.0.5.21", "lastSeenAt": "2025-01-15T12:25:00Z" }
}
Regras:

eventId obrigatório e único → chave de idempotência (source_id + external_id).

type segue enumeração acordada: camera.offline, camera.online, dvr.storage.full, alarm.triggered, alarm.cleared, link.down, link.up.

Resposta: 202 Accepted com { "received": true } ou 200 com { "duplicated": true }.

4.4. Resolução de cadastros
Fluxo:

NOC recebe evento com equipmentExternalId.

Consulta equipment local por external_ref.

Se não encontrar: consulta SIGAV GET /api/equipment/{externalId} (cacheado em Redis por 5 min).

Se SIGAV não retornar: cria incidente sem equipamento vinculado e registra payload.unresolved=true.

Se encontrar: cria/atualiza equipment local (upsert pelo external_ref) e vincula.

4.5. Retentativa e dead-letter
Falha transitória (5xx, timeout): retry com backoff exponencial 2s, 4s, 8s, 16s, 32s (máx 5 tentativas).

Falha permanente (4xx): registrar em integration_logs com success=false e não repetir.

Após 5 tentativas: persistir em fila dlq:sigav no Redis e alertar operador.

Todo ciclo grava em integration_logs (payload truncado em 8 KB; nunca segredos).

4.6. Contratos consumidos do SIGAV (NOC → SIGAV)
Método	Rota	Uso
GET	/api/locations	Sincronizar locais
GET	/api/equipment?updatedSince=...	Sincronizar equipamentos
GET	/api/equipment/{id}	Consulta pontual
POST	/api/events	Envio de eventos do NOC para o SIGAV (opcional, se acordado)
4.7. Versionamento
Header X-API-Version: 2025-01 em outbound.

Versão do contrato de webhook em X-Contract-Version. NOC aceita 1.x; rejeita >=2.0 com 426 Upgrade Required.

4.8. Critérios de aceite (SPEC-04)
Teste de ponta a ponta com evento real do SIGAV: 202 + idempotência em reenvio.

Teste de falha: SIGAV indisponível → retentativas observadas em integration_logs.

Teste de assinatura inválida: rejeitado com 401.

Teste de evento com equipmentExternalId inexistente: incidente criado sem vínculo, sinalizado.

Nenhum log contém token/secret.

SPEC-05 — Monitoramento (Zabbix + Prometheus + Blackbox)
5.1. Zabbix — organização
Grupo de hosts	Conteúdo
NOC/Servers	Servidores Linux/Windows
NOC/Network	Switches, roteadores
NOC/Security	Câmeras, DVRs/NVRs
NOC/Databases	SGBDs
NOC/Links	Links de internet (por link)
NOC/Self	Própria plataforma NOC
5.2. Templates Zabbix (obrigatórios)
Template	Itens-chave	Triggers
Template NOC Linux Server	agent.ping, system.cpu.util[*,avg1m], vm.memory.utilization, vfs.fs.size[*,pused], proc.num, system.uptime	Host down (3 ciclos), CPU > 90% 5m, mem > 90% 5m, disco > 85% / 95%
Template NOC Windows Server	agent.ping, system.cpu.util, vm.memory.utilization, vfs.fs.size	idem
Template NOC Switch SNMP	snmp.get[ifOperStatus.*], ifInOctets, ifOutOctets, ifInErrors, ifOutDiscards, snmp.get[sysUpTime]	Porta down (exceções configuradas), erros > 1% em 5m
Template NOC Camera HTTP	net.tcp.service[http,{HOST.CONN},$HTTP_PORT], net.tcp.service[rtsp,{HOST.CONN},$RTSP_PORT], icmpping	ICMP 3 ciclos down; HTTP down; RTSP down
Template NOC DVR/NVR	HTTP, RTSP, porta web, canais via API (custom item com UserParameter)	Canal offline, gravação parada, disco cheio
Template NOC Link	icmppingloss[ref1], icmppingsec[ref1], net.dns[ref], icmpping para 2+ destinos	Perda > 20% 3m; latência > 300ms 3m; DNS falha
Template NOC Disk/RAID Linux	vfs.fs.size, mdadm via UserParameter (mdadm.status[*]), SMART via smartctl	RAID degradado; disco ausente; SMART fail; reconstrução em andamento
Template NOC Database	net.tcp.service, query custom (conexões, espaço, replicação)	DB down; conexões > 80%; espaço > 85%
Template NOC Self	agent.ping, containers via docker.*, filas Redis	Qualquer serviço do stack NOC down
5.3. UserParameter obrigatórios (agente Linux)
text
UserParameter=noc.mdadm.status[*],sudo /usr/local/bin/noc-mdadm.sh "$1"
UserParameter=noc.smart.status[*],sudo /usr/local/bin/noc-smart.sh "$1"
UserParameter=noc.raid.hw[*],sudo /usr/local/bin/noc-raid-hw.sh "$1"
UserParameter=noc.docker.ps, docker ps --format '{{.Names}}' | wc -l
Scripts noc-mdadm.sh, noc-smart.sh, noc-raid-hw.sh:

Somente leitura. Proibido executar mdadm --create, --stop, fsck, mkfs, mount, umount, smartctl -t fora de rotina de diagnóstico autorizada.

Retornam código 0 e valor numérico/string no formato esperado pela chave.

Saída limitada a 255 bytes.

5.4. Prometheus (uso restrito)
Coleta apenas aplicações que exponham /metrics (ex.: backend NOC, exporters específicos).

scrape_interval: 30s, evaluation_interval: 30s, retention: 30d.

Sem duplicar itens já coletados pelo Zabbix (CPU/RAM/disco de servidores são do Zabbix).

prometheus.yml mínimo:

yaml
global:
  scrape_interval: 30s
scrape_configs:
  - job_name: 'noc-backend'
    metrics_path: '/metrics'
    static_configs:
      - targets: ['noc-backend:3000']
  - job_name: 'blackbox'
    metrics_path: /probe
    params: { module: [http_2xx] }
    static_configs:
      - targets: ['https://sigav.exemplo.local']
    relabel_configs:
      - source_labels: [__address__]
        target_label: __param_target
      - target_label: __address__
        replacement: blackbox:9115
5.5. Blackbox Exporter
Módulos mínimos em blackbox.yml:

yaml
modules:
  http_2xx:
    prober: http
    timeout: 5s
    http:
      preferred_ip_protocol: ip4
      valid_status_codes: [200,204,301,302]
  tcp_connect:
    prober: tcp
    timeout: 5s
  dns_udp:
    prober: dns
    dns:
      query_name: "exemplo.local"
      query_type: "A"
  icmp:
    prober: icmp
    timeout: 3s
Alvos: endpoints HTTP/HTTPS de aplicações críticas, portas TCP de DVRs/câmeras, DNS interno, gateways de link.

5.6. Mapeamento Zabbix → NOC
Zabbix envia eventos via webhook para POST /api/v1/events/ingest com source=zabbix.

Payload padronizado (SPEC-03 §3.5). externalId = trigger_eventid.

NOC mantém external_ref de equipamento = hostid do Zabbix.

5.7. Critérios de aceite (SPEC-05)
Templates importados; hosts de teste com todos os triggers validados.

Testes de falha: derrubar serviço → trigger dispara → evento chega ao NOC → incidente criado.

RAID degradado simulado em VM de teste sem executar ação corretiva automática.

Links monitorados com 2+ destinos de referência; teste de falha de 1 destino não gera P1.

Nenhum item Zabbix executa comando destrutivo (revisão de UserParameter).

SPEC-06 — Grafana (Dashboards)
6.1. Datasources provisionados
Nome	Tipo	Uso
Zabbix	plugin alexanderzobnin-zabbix-datasource	Métricas de infraestrutura
Prometheus	prometheus	Métricas de aplicação
NOC-Postgres	postgres (read-only)	KPIs de incidentes/eventos
6.2. Dashboards obrigatórios (provisionados em provisioning/dashboards/)
NOC — Visão Geral (TV) — status geral, contadores P1/P2, links, top incidentes.

NOC — Servidores — CPU/RAM/disco por host, uptime, top consumidores.

NOC — Rede — interfaces up/down, tráfego, erros, descartes.

NOC — Segurança Eletrônica — câmeras online/offline, DVRs, canais, gravações.

NOC — Links — latência, perda, DNS por link, histórico de quedas.

NOC — Bancos de Dados — conexões, espaço, replicação, backup.

NOC — Armazenamento/RAID — estado dos arrays, SMART, espaço.

NOC — Incidentes — abertos por severidade, MTTR, tempo de reconhecimento.

6.3. Regras
Atualização automática: TV = 30s; técnicos = 60s; históricos = 5m.

Indicação de "dados desatualizados" quando now - lastUpdate > 3 × refresh.

Variáveis de template: $location, $group, $severity.

Acesso: viewer e tv somente leitura; operator/admin com edição limitada.

Nenhum segredo em anotações ou links.

6.4. Critérios de aceite (SPEC-06)
Dashboards carregam sem erro após docker compose up.

TV renderiza em 1920×1080 sem scroll e sem corte.

Dados refletem Zabbix/Postgres em até 60s.

Usuário tv não acessa configurações.

SPEC-07 — Frontend (Next.js + TypeScript)
7.1. Estrutura
text
noc-frontend/
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (app)/dashboard/page.tsx
│   │   ├── (app)/equipment/page.tsx
│   │   ├── (app)/equipment/[id]/page.tsx
│   │   ├── (app)/incidents/page.tsx
│   │   ├── (app)/incidents/[id]/page.tsx
│   │   ├── (app)/maintenance/page.tsx
│   │   ├── (app)/admin/users/page.tsx
│   │   ├── (tv)/tv/page.tsx
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                    # shadcn/ui
│   │   ├── charts/
│   │   ├── status-badge/
│   │   └── incident-timeline/
│   ├── lib/
│   │   ├── api-client.ts          # fetch tipado + refresh automático
│   │   ├── auth.ts
│   │   ├── ws.ts                  # WebSocket/SSE
│   │   └── rbac.ts
│   ├── hooks/
│   └── types/
├── public/
└── next.config.js
7.2. Requisitos funcionais
Login: usuário/senha; token em cookie httpOnly + Secure + SameSite=Strict (access) e refresh em cookie separado.

RBAC no cliente: menus e ações filtrados por papel; backend é a fonte de verdade.

Dashboard: cards de status geral, P1/P2 ativos, links, top incidentes.

Equipamentos: tabela com filtros, busca, paginação server-side; detalhe com métricas e histórico.

Incidentes: lista com filtros; detalhe com timeline, ack/resolve/close, comentários.

TV: rota /tv pública apenas com token de leitura dedicado (tv role); atualização via SSE/WebSocket; sem navegação; fullscreen.

Atualização em tempo real: SSE em /api/v1/stream/panels/tv (mais simples que WS para TV) e WebSocket para operadores.

Tratamento de dados desatualizados: badge visível quando generatedAt > 60s.

7.3. Requisitos não funcionais
TypeScript strict.

SSR/ISR para páginas de leitura; client components apenas onde há interatividade.

Acessibilidade AA (contraste, foco, navegação por teclado).

Bundle inicial < 250 KB gzip.

Sem any implícito; sem console.log em produção.

Variáveis públicas NEXT_PUBLIC_* apenas para URL da API e nome do ambiente.

7.4. Critérios de aceite (SPEC-07)
Login/logout/refresh funcionando; token expirado renova sem interação.

Rota /tv funciona em TV 1080p por 24h sem memory leak aparente.

Lighthouse ≥ 90 em performance e acessibilidade nas telas principais.

Nenhum segredo em bundle público.

SPEC-08 — Backend (NestJS + TypeScript)
8.1. Estrutura
text
noc-backend/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── common/
│   │   ├── guards/          # JwtAuthGuard, RolesGuard, HmacGuard
│   │   ├── interceptors/    # logging, audit, timeout
│   │   ├── filters/         # http-exception, integration-exception
│   │   └── pipes/           # validation
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── equipment/
│   │   ├── events/
│   │   ├── incidents/
│   │   ├── panels/
│   │   ├── integrations/
│   │   │   ├── sigav/
│   │   │   └── zabbix/
│   │   ├── notifications/
│   │   ├── maintenance/
│   │   └── audit/
│   ├── infra/
│   │   ├── database/        # Prisma/TypeORM
│   │   ├── redis/
│   │   └── queue/           # BullMQ
│   └── config/
└── test/
8.2. Requisitos técnicos
NestJS 10+, Node 20 LTS, TypeScript strict.

ORM: Prisma (preferencial) ou TypeORM; migrações versionadas.

Fila: BullMQ + Redis para retentativas de integração e notificações.

Validação: class-validator + class-transformer; ValidationPipe global com whitelist: true.

Autenticação: JWT RS256; chaves em /run/secrets.

Senhas: argon2id, parâmetros memoryCost=19456, timeCost=2, parallelism=1.

Auditoria: interceptor global grava audit_logs para mutações.

Health: /health/live e /health/ready (checa Postgres, Redis, Zabbix API).

Métricas: /metrics (Prometheus) com http_requests_total, http_request_duration_seconds.

Logs: JSON estruturado (pino), correlação por X-Request-Id; sem PII/segredos.

Timeout: 15s para chamadas externas; circuit breaker (opossum) para SIGAV.

8.3. Regras de negócio críticas
Ingestão idempotente (UNIQUE (source_id, external_id)).

Deduplicação de incidentes por dedup_key (hash de equipment_id + category + título normalizado), com janela de 5 min.

Agrupamento: eventos do mesmo equipamento/categoria dentro de 60s viram um incidente com contador.

Dependências: se equipment.dependencies (JSONB) contém pai offline, eventos filhos são marcados como caused_by e não geram P1 próprio.

Período de tolerância (flapping): trigger precisa persistir 2 ciclos antes de abrir P1 (configurável por template).

Supressão por manutenção: se maintenance ativa cobre o equipamento, eventos são registrados mas não geram notificação/incidente P1/P2 (marcados suppressed).

8.4. Notificações
Canais: webhook (genérico), e-mail (SMTP), TV (SSE), Teams/Slack (webhook).

Regras por severidade e papel; template configurável.

Retentativa via BullMQ (3 tentativas, backoff 5s/30s/2m).

Registro em notifications com status.

8.5. Critérios de aceite (SPEC-08)
Cobertura de testes ≥ 70% em módulos de domínio.

Testes e2e para: login, ingestão idempotente, transições de incidente, integração SIGAV.

/health/ready retorna 503 se Postgres ou Redis cair.

Logs sem segredos (verificação por grep em pipeline).

Circuit breaker abre após 5 falhas consecutivas no SIGAV.

SPEC-09 — Segurança
9.1. Autenticação e autorização
Papel	Permissões
admin	Tudo, incluindo usuários, integrações, auditoria
operator	Ver tudo; criar/editar equipamentos; ack/resolve/close incidentes; manutenção
viewer	Somente leitura
tv	Somente leitura de /panels/tv e /stream/panels/tv
Sessão: access token 15 min; refresh 7 dias com rotação; revogação em logout.

MFA opcional para admin (TOTP) — recomendado.

Bloqueio após 5 tentativas falhas em 15 min (Redis).

9.2. Transporte e rede
TLS 1.2+ em todas as interfaces públicas; HSTS habilitado.

nginx como único ponto de entrada; certificados em /opt/noc/secrets/tls/.

Redes Docker segregadas (SPEC-01).

Firewall do host: apenas 80/443 e porta de administração SSH restrita.

SNMPv3 (authPriv) sempre que suportado; SNMPv2c somente em VLAN isolada e com ACL.

9.3. Segredos
.env com 0600, dono root:root (ou usuário do compose).

Segredos sensíveis (chaves JWT, senhas de banco) em Docker secrets ou arquivos em /opt/noc/secrets/.

Nunca em imagens, Git, logs ou respostas de API.

Rotação semestral documentada.

9.4. Auditoria e logs
Toda mutação em audit_logs (ator, IP, entidade, antes/depois).

Logs de aplicação em JSON, retenção 90 dias, rotação por tamanho.

Logs de integração em integration_logs (payload truncado, sem segredos).

Alertas sobre acessos suspeitos (múltiplas falhas de login, IPs incomuns).

9.5. Backups
PostgreSQL NOC: pg_dump diário às 02:00, retenção 30 dias, cópia externa (S3/rsync) criptografada.

PostgreSQL Zabbix: idem.

Grafana: exportação de dashboards e banco.

Configurações (/opt/noc/config, .env criptografado): backup semanal.

Teste de restauração mensal obrigatório com registro em ata.

9.6. Critérios de aceite (SPEC-09)
Scan de portas externas mostra apenas 80/443.

Teste de força bruta bloqueado após 5 tentativas.

Nenhum segredo em docker inspect, imagens ou logs (verificação automatizada).

Restauração de backup validada em ambiente isolado.

SPEC-10 — Observabilidade e Alertas da Própria Plataforma
10.1. Itens monitorados (template NOC/Self)
Componente	Item	Trigger
noc-backend	/health/ready	2 falhas → P1
noc-frontend	HTTP 200 em /	2 falhas → P1
noc-postgres	conexão + espaço	down → P1; >85% → P2
noc-redis	PING	falha → P2
zabbix-server	processo + fila	fila > 1000 → P2
zabbix-db	conexão + espaço	down → P1
grafana	HTTP 200	falha → P3
prometheus	/-/healthy	falha → P3
blackbox	/-/healthy	falha → P3
nginx	HTTP 200 + certificado	expira < 15 dias → P3
10.2. Fonte independente
Monitoramento da plataforma NOC por instância externa (ex.: Zabbix em outro host ou serviço de uptime externo) para detectar falha total do stack.

Pelo menos um check externo (HTTP 200 em NOC_PUBLIC_URL/health) com alerta por e-mail/Telegram.

10.3. Critérios de aceite (SPEC-10)
Derrubar noc-backend gera alerta em < 2 min.

Derrubar noc-postgres gera alerta em < 2 min.

Certificado expirando gera alerta 15 dias antes.

Alerta externo configurado e testado.

SPEC-11 — Implantação e Operação
11.1. Ordem de implantação (mapa às fases da spec original)
Fase	Entregável	Specs envolvidas
1. Levantamento	Inventário do host (comandos da §14 da spec original) + inventário de rede/equipamentos	—
2. Base de monitoramento	zabbix-server, zabbix-web, zabbix-db no ar; coleta básica	SPEC-01, SPEC-05
3. Infraestrutura	Templates de servidor, rede, disco/RAID, links	SPEC-05
4. Segurança eletrônica	Templates de câmeras, DVRs, alarmes	SPEC-05
5. Aplicação NOC	Backend + frontend + banco próprio	SPEC-02, SPEC-03, SPEC-07, SPEC-08
6. Integração SIGAV	Webhook + sincronização de cadastros	SPEC-04
7. Painéis e notificações	Dashboards Grafana + TV + notificações	SPEC-06, SPEC-08 §8.4
8. Homologação	Testes de falha, restauração, segurança	SPEC-09, SPEC-12
11.2. Runbook operacional (mínimo)
Iniciar/parar: docker compose up -d / down (nunca down -v em produção).

Atualizar imagem: docker compose pull <svc> && docker compose up -d <svc>; janela de manutenção.

Backup manual: ./scripts/backup.sh (gera dumps + configs + checksum).

Restaurar: ./scripts/restore.sh <backup> — procedimento documentado, testado.

Rotacionar segredo: procedimento documentado; sem downtime para JWT (chave dupla temporária).

Ver logs: docker compose logs -f --tail=200 <svc>.

Diagnóstico rápido: ./scripts/healthcheck.sh (checa todos os endpoints e portas).

11.3. Critérios de aceite (SPEC-11)
Runbook revisado por operação.

Scripts de backup/restore testados em ambiente de homologação.

Procedimento de rollback documentado por fase.

SPEC-12 — Critérios de Aceite e Plano de Testes
12.1. Matriz de testes (mapeada aos 12 itens da §12 original)
#	Teste	Método	Resultado esperado
1	Coleta de métricas de servidores	Host de teste com agente	CPU/RAM/disco/uptime visíveis no Zabbix e Grafana
2	Detecção de indisponibilidade	Desligar VM de teste	Trigger em ≤ 3 ciclos; incidente P1 no NOC em ≤ 2 min
3	RAID degradado sem ação destrutiva	VM com mdadm em RAID1; retirar disco	Trigger RAID degradado; nenhum comando corretivo executado (auditoria de UserParameter)
4	Câmeras e DVRs compatíveis	Câmera IP de teste	ICMP + HTTP + RTSP monitorados; offline detectado
5	Falha e recuperação de link	Bloquear destino de referência	Perda/latência detectadas; 2º destino evita P1 indevido; recuperação em ≤ 5 min
6	Recebimento, dedup e histórico	Reenvio de mesmo evento	1 evento, 1 incidente; histórico completo
7	Autenticação e autorização	Matriz de papéis	viewer não edita; tv só acessa painel TV
8	Integração SIGAV	Evento real + SIGAV offline	202; retentativas em log; DLQ após 5 falhas
9	Painéis em navegador e TV	TV 1080p 24h	Atualização contínua; sem vazamento de memória; badge de dados desatualizados
10	Backup e restauração	Restaurar dump em ambiente isolado	Sistema funcional; dados íntegros
11	Alerta sobre a própria plataforma	Derrubar noc-backend	Alerta em ≤ 2 min via monitor externo
12	Portas, permissões, segredos e logs	Scan + grep	Apenas 80/443 expostos; sem segredos em logs/imagens
12.2. Definição de "pronto" (DoD)
Código com testes automatizados passando.

OpenAPI atualizado.

Migração aplicada e reversível.

Documentação de operação atualizada.

Revisão de segurança (checklist SPEC-09).

Aceite formal da operação.

12.3. Riscos residuais e mitigação
Risco	Mitigação
Concorrência por I/O no host	Limites de CPU/mem; SSD obrigatório para bancos; monitorar iowait
HD mecânico para métricas	Bloquear em produção; exigir SSD (SPEC-01 §1.4)
Falsos positivos em links	Múltiplos destinos de referência; tolerância de 3 ciclos
Exposição de interfaces admin	nginx como único entrypoint; firewall; RBAC
Alteração não planejada em RAID	UserParameter somente leitura; revisão de código; auditoria
Duplicidade/perda de eventos	Idempotência no banco; DLQ; logs de integração
Crescimento do banco	Retenção configurada; particionamento; alerta de espaço
Anexo A — Checklist de inventário (pré-implantação)
Executar no host Ubuntu conforme §14 da spec original e anexar saída a /opt/noc/docs/inventario-<data>.txt. Complementar com:

bash
# Serviços existentes
systemctl list-units --type=service --state=running
# Portas e processos
sudo ss -lntup
# Rede
ip -br addr; ip route
# Firewall
sudo ufw status verbose || sudo nft list ruleset
# Discos e SMART
sudo smartctl --scan
# RAID
cat /proc/mdstat
# Docker
docker ps -a; docker network ls; docker volume ls
Anexo B — Matriz de rastreabilidade
Requisito da spec original	Spec de implementação
§3 Arquitetura	SPEC-01
§4 Integração SIGAV	SPEC-04
§5 Modelo de dados	SPEC-02
§6 Severidade/eventos	SPEC-08 §8.3
§7 Monitoramento específico	SPEC-05
§8 Infraestrutura	SPEC-01, SPEC-11
§9 Segurança	SPEC-09
§10 Painéis	SPEC-06, SPEC-07, SPEC-03 §3.6
§11 Fases	SPEC-11 §11.1
§12 Critérios de aceite	SPEC-12
§13 Riscos	SPEC-12 §12.3
Estas 12 specs cobrem a implementação executável da plataforma. Recomenda-se aprovar SPEC-01, SPEC-02 e SPEC-09 antes de iniciar a Fase 2, e SPEC-04 antes da Fase 6, pois concentram decisões estruturais e de segurança que impactam todas as fases seguintes.