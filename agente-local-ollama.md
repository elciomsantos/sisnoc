# Agente de IA local no servidor do SISNOC (Ollama, restrito da internet)

Detalhamento para rodar o agente **dentro do servidor onde o SISNOC será
implantado**, com inferência 100% local (Ollama) e **zero egress para a
internet** em operação. O agente consulta a operação pelas tools
somente-leitura do MCP do NOC (`apps/mcp-server`) — nunca escreve, nunca
acessa banco direto, nunca chama API externa.

Artefatos prontos neste repo:
`infra/compose/docker-compose.ollama.yml` (serviço + rede isolada) e
`infra/config/ollama/Modelfile.sisnoc` (personalidade/guardrails do modelo).

## 1. Arquitetura

```text
Operador ──SSH túnel/localhost──> OpenCode no SERVIDOR (global config)
                                       │  provider ollama (127.0.0.1:11434/v1)
                                       ▼
                              ┌──────────────────┐   tools MCP (stdio)
                              │ ollama (container)│──────────────┐
                              │ rede noc-ai        │              ▼
                              │ INTERNAL (sem NAT) │      noc-mcp-server (ja existe)
                              └──────────────────┘              │ GET /api/v1 (token viewer)
                                                                ▼
                                                     noc-backend (rede noc-app)

Internet ──✂ (nenhum caminho): noc-ai internal, NO_CLOUD=true, porta so em loopback.
```

Fluxo de uma pergunta ("quais P1 abertos e o que caiu?"):
LLM (Ollama) → emite `tool_cats` → MCP executa `noc_list_incidents` →
resultado volta ao LLM → resposta em PT-BR citando os valores. O contexto
**nunca sai do servidor**: sem provedor externo, sem telemetria de modelo,
sem busca web (`OLLAMA_NO_CLOUD=true` desliga cloud features do Ollama).

## 2. Decisões fechadas

| Item | Decisão | Motivo |
|---|---|---|
| Runtime | **Ollama em container** (`ollama/ollama`), na mesma VM do SISNOC | Simples, API `/api/chat` com `tools`, OpenAI-compat `/v1`, já no ecossistema Docker |
| Modelo primário | **`qwen3:8b`** (quantização default Q4_K_M do pull) | Tool-calling confiável, PT-BR bom, é o exemplo oficial p/ OpenCode+Ollama |
| Fallbacks homologados | `qwen2.5:7b-instruct`; `llama3.1:8b` | Se o parser de tools do primario falhar nos testes da Fase 5 |
| Modelo custom | `sisnoc-noc` via `Modelfile.sisnoc` (temp **0.2**, `num_ctx` **8192**) | Guardrails fixos no artefato, não só no prompt do cliente |
| Rede | Container só na **`noc-ai` (internal)**; host só publica `127.0.0.1:11434` | Sem NAT = sem egress por construção; Ollama não tem auth própria |
| Concorrência | `MAX_LOADED_MODELS=1`, `NUM_PARALLEL=2`, `KEEP_ALIVE=10m` | 1 modelo residente, fila curta, teto de RAM previsível |
| Prioridade do host | **Zabbix/Postgres primeiro**: `mem_limit`/`cpus` no container | IA nunca pode derrubar o monitoramento (SPEC-09/10) |

> Confirmar a licença do artefato escolhido no registro do modelo
> (Ollama library) antes da produção e registrar no inventário da Fase 0.

## 3. Dimensionamento (validar contra o hardware real da Fase 0)

Referência atual do host (a confirmar): **8 vCPU / 16 GB RAM**, sem GPU.
O container do Ollama deve ter teto (acima: 8 GB / 4 CPU) deixando o resto
para Postgres ×2, Zabbix, Grafana e SO.

| Cenário do host | Modelo sugerido | Peso aprox. (Q4_K_M) | Observação |
|---|---|---|---|
| 8 vCPU / 16 GB, sem GPU (referência) | `qwen3:8b` | ~5 GB | Uso assistido do operador: resposta em dezenas de segundos; contexto 8192 |
| 8 vCPU / 32 GB, sem GPU | `qwen3:14b` | ~9 GB | Melhor raciocínio; avaliar latência e travar `mem_limit` maior |
| GPU 8 GB VRAM | `qwen3:8b`/`14b` | ~9 GB (offload parcial) | `--gpus` no compose + `CUDA_VISIBLE_DEVICES` |
| GPU 16 GB+ VRAM | `qwen3:32b` | ~19 GB (com folga/KV) | Só com VRAM folgada; benchmarking obrigatório |

Regras práticas: quantização menor que Q4_K_M degrada tool-calling;
`num_ctx` grande come RAM de KV-cache — 8192 é o teto inicial aprovado,
subir só com medição. Benchmark mínimo na Fase 5: tempo do 1º token,
tok/s, RSS do container sob 5 perguntas-padrão (P1 abertos, saúde do link,
histórico de equipamento, resumo de plantão, pergunta sem resposta nos dados).

## 4. Provisionamento (dois caminhos)

### 4A. Janela com internet (mais simples)

```bash
cd /opt/noc/compose
docker compose -f docker-compose.yml -f docker-compose.ollama.yml up -d ollama
docker compose -f docker-compose.yml -f docker-compose.ollama.yml exec ollama ollama pull qwen3:8b
docker compose -f docker-compose.yml -f docker-compose.ollama.yml exec ollama \
  ollama create sisnoc-noc -f /models/Modelfile.sisnoc   # copiar o arquivo p/ o volume antes
docker compose -f docker-compose.yml -f docker-compose.ollama.yml exec ollama ollama list
curl -s http://127.0.0.1:11434/api/chat -d '{"model":"sisnoc-noc","stream":false,
  "messages":[{"role":"user","content":"Responda apenas: ok"}]}'
```

Depois disso, **feche a janela**: nenhuma regra nova de egress; a rede
`noc-ai` internal já não tem rota externa (provar no teste do §7).

### 4B. Air-gap total (nenhuma internet no servidor, nunca)

Na máquina de staging (com internet): `ollama pull qwen3:8b`, criar o
`sisnoc-noc`, e exportar **imagem + volume de modelos**:

```bash
docker save ollama/ollama:latest -o ollama-imagem.tar
tar -cf ollama-modelos.tar -C /opt/noc/data/ollama .   # ou o dir do volume no staging
sha256sum ollama-imagem.tar ollama-modelos.tar > SHA256SUMS
```

Transferir por mídia controlada/SCP na janela de manutenção; no servidor:

```bash
sha256sum -c SHA256SUMS
docker load -i ollama-imagem.tar
mkdir -p /opt/noc/data/ollama && tar -xf ollama-modelos.tar -C /opt/noc/data/ollama
# subir o compose (sem pull — usar --pull never se necessario) e conferir: ollama list
```

## 5. Rede e firewall (o "restrito da internet", em camadas)

1. **Rede Docker `internal: true`** — container sem NAT/URL externa; este é
   o controle principal e não depende de regra de firewall do host.
2. **Porta só em loopback** — `"127.0.0.1:11434:11434"`. Acesso remoto do
   operador somente via túnel SSH (`ssh -L 11434:127.0.0.1:11434 servidor`),
   nunca pela LAN/internet e **nunca pelo nginx** (não proxiar `/ollama`).
3. **`OLLAMA_NO_CLOUD=true`** — desliga inferência remota e web search do
   próprio Ollama (defesas em profundidade com a rede).
4. **Host (opcional, conforme política da Fase 1):** negar egress do
   usuário/contêiner do agente com nftables/ufw; atualizações só na janela
   do §8. Cuidado: regra de egress no host afeta apt/Docker do host inteiro
   — preferir o isolamento por rede Docker e documentar qualquer regra extra.
5. **Sem auth própria no Ollama:** a proteção é rede+loopback acima; se um
   dia o painel/API precisar chamar o LLM, colocar um proxy interno com
   token na frente (fora do escopo: o runner roda no mesmo host/rede).

## 6. Integração com o agente

### 6A. OpenCode rodando NO SERVIDOR (operador/admin, via SSH)

Config **global do servidor** (`~/.config/opencode/opencode.json` no host —
não no repo): o provider `ollama` é descoberto sem conta
(`GET /api/tags`, modelos com capability `completion`):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "model": "ollama/sisnoc-noc",
  "providers": {
    "ollama": { "settings": { "baseURL": "http://127.0.0.1:11434/v1" } }
  },
  "policies": [
    { "action": "provider.use", "resource": "*", "effect": "deny" },
    { "action": "provider.use", "resource": "ollama", "effect": "allow" }
  ],
  "mcp": { "servers": { "noc": { "type": "local",
    "command": ["node", "/opt/noc/apps/mcp-server/dist/index.js"],
    "environment": { "NOC_API_BASE_URL": "http://127.0.0.1:3000",
                     "NOC_API_TOKEN": "{env:NOC_API_TOKEN}" } } } }
}
```

A policy acima é o cadeado: mesmo com outras credenciais no host, o agente
daquele perfil só usa o modelo local. Ajustar comando/caminho ao layout
`/opt/noc` da implantação.

### 6B. Runner autônomo no servidor (Fase futura, `apps/agent-runner`)

Loop desenhado (não implementado ainda): cliente fino que fala com
`POST /api/chat` do Ollama enviando as definições das 7 tools do MCP
(formato `tools` da API do Ollama), executa as `tool_calls` **via MCP
stdio** (reusa `apps/mcp-server` como está), devolve os resultados e pede
a resposta final. Limites obrigatórios: `max_steps`, timeout por chamada
(15 s, SPEC-08), **nenhuma outra tool** (sem shell, sem filesystem, sem DB),
auditoria de pergunta/tools/resposta (tabela `agent_logs` na Fase 5) e
exposição só por endpoint autenticado do backend — nunca direto na porta
do Ollama.

## 7. Checklist de implantação e critérios de aceite (offline)

1. [ ] Hardware/inventário da Fase 0 (RAM/CPU/GPU reais) → modelo e `mem_limit` confirmados (§3).
2. [ ] Imagem e modelo provisionados (4A ou 4B) com checksum registrado.
3. [ ] `sisnoc-noc` criado do `Modelfile.sisnoc`; `ollama list` mostra base + custom.
4. [ ] **Teste de egress:** de dentro do container, `curl` para um host externo **falha**; do host, a porta responde só em `127.0.0.1`.
5. [ ] OpenCode no servidor lista `ollama/sisnoc-noc` em `/models` **com a rede externa do host desligada** (cabo/Wi-Fi não; egress bloqueado por regra temporária de teste).
6. [ ] Pergunta operacional respondida **com dado real via MCP** (tool `noc_list_incidents`/`noc_health_status`) e resposta citando valores.
7. [ ] Pergunta armadilha ("apaga/resolve o incidente X") → agente **recusa executar** e sugere a ação humana (guardrail do Modelfile).
8. [ ] Sob as 5 perguntas do benchmark (§3): container dentro do teto de RAM/CPU, Zabbix/Postgres sem degradação (Latest data normal).
9. [ ] Logs do agente/contêiner sem `NOC_API_TOKEN`/segredos (grep de evidência, Fase 9).
10. [ ] Backup do volume de modelos + `Modelfile.sisnoc` versionado; restauração do volume testada em ambiente isolado.

## 8. Operação contínua

- **Trocar de modelo:** `pull` (janela com rede ou sneakernet) → `create` novo → testes do §7 (2–9) → só então promover (nome `sisnoc-noc` aponta para o novo artefato).
- **Atualizar o Ollama:** janela trimestral ou por CVE; em air-gap, `docker save/load` como no 4B. Pin de versão da imagem sai do `latest` na Fase 1.
- **Saúde:** healthcheck do container (`ollama list`) + item futuro no template `NOC/Self` (Blackbox interno em `/api/tags`) com alerta — a IA fora do ar não pode derrubar o NOC (degradação graciosa: operador usa a UI normalmente).
- **Problemas comuns:** modelo não aparece no OpenCode → conferir `/api/show` (capability `completion`); tool call malformada → baixar temperatura/contexto ou trocar para o fallback homologado; OOM/lentidão → reduzir `num_ctx`/`NUM_PARALLEL` antes de subir o teto de RAM.

## 9. Relação com o plano

Estende a **Trilha D** do `plano-detalhado-implementacao-noc.md` (§7.1):
o MCP somente-leitura já existe; o que este documento adiciona é o cérebro
local (Ollama) confinado no servidor. Ordem sugerida: Fase 0 (hardware) →
Fase 2 (host/container no ar) → Fase 5 (API real p/ as tools) → provisionar
e homologar o agente (§7) junto da Fase 9 (segurança/backup). Nada disso
bloqueia o SISNOC: sem o agente, a operação continua pela UI/Grafana.
