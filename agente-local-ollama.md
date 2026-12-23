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

## 3. Especificação do servidor para o `qwen3:8b`

Artefato (Ollama library): **8,19B parâmetros, Q4_K_M, 5,2 GB em disco,
licença Apache-2.0**, tools + thinking. Toda a conta abaixo parte desses
5,2 GB — e é por isso que ele roda bem até sem GPU, mas pede teto de RAM
respeitável quando **coabita** com o stack do SISNOC no mesmo host.

### 3.1 Conta de memória (por que 8 GB é o piso do container)

| Componente | Tamanho |
|---|---|
| Pesos Q4_K_M residentes (modelo carregado) | 5,2 GB |
| KV-cache fp16 @ ctx 4096 (144 KiB/token: 2×36 layers×8 kv-heads×128 dim×2 B) | ~0,6 GB |
| KV-cache fp16 @ ctx 8192 (nosso teto no Modelfile) | ~1,2 GB |
| Buffers de computação/overhead do runtime (margem) | ~0,5–1,0 GB |
| **Total residente estimado @ ctx 8192** | **~6,9–7,4 GB** |

Consequências: `mem_limit` do container de **8 GB é o mínimo operacional**
(justo; praticamente o ctx 8192 pede folga) e **10–12 GB é o recomendado**
quando o host comporta. Com `OLLAMA_KV_CACHE_TYPE=q8_0` o KV-cache cai
~pela metade (≈0,6 GB @8192) à custa de perda pequena de precisão —
alternativa válida se a RAM apertar, a homologar no benchmark. Swap **não**
é RAM para o modelo: swap além de uma folga mínima (≤2 GB) significa
latência de geração desastrosa; trate qualquer uso contínuo de swap como
subdimensionamento, não como solução.

### 3.2 Cenários de servidor (host x86_64, Ubuntu Server + Docker)

| Perfil | CPU | RAM total (teto do Ollama) | GPU / VRAM | Disco p/ modelos | Contexto | Uso |
|---|---|---|---|---|---|---|
| **A — Mínimo/teste** | 4 vCPU c/ AVX2 | 12 GB (cap 6 GB) | — | ≥20 GB SSD (5,2 GB do modelo + imagem + folga) | 4096 | Homologação funcional; resposta lenta (minutos) |
| **B — Referência atual (8 vCPU/16 GB)** | 8 vCPU modernas | 16 GB (cap **8 GB/4 CPU**, compose atual) | — | ≥20 GB SSD | 4096–8192 | Operador assistido pelo terminal; monitorar RAM/iowait no Zabbix |
| **C — Recomendado em produção** | 16 vCPU (8c/16t) recentes | **32 GB** (cap 10–12 GB) | — (opcional) | **100 GB NVMe** p/ dados+modelos | 8192 | Folga p/ stack SISNOC + IA; sem contenção |
| **D — Com GPU (latência baixa)** | 8 vCPU | 32 GB | **12 GB VRAM** (8 GB = mínimo apertado @8192) | 100 GB NVMe | 8192 | Runner autônomo quase em tempo real; exige driver NVIDIA + toolkit |

Notas de plataforma: x86_64 com **AVX2** (instruções dos kernels do
llama.cpp embutido no Ollama); **largura de banda de memória é o gargalo**
em CPU — DDR5 dual-channel vale mais que núcleos extras além de ~8.
GPU é **opcional** neste desenho: sem ela o `qwen3:8b` funciona (perfil B/C);
com GPU NVIDIA (`--gpus` no compose futuro + `CUDA_VISIBLE_DEVICES`),
a geração acelera uma ordem de grandeza e abre caminho p/ modelos maiores.

### 3.3 Desempenho esperado (estimativas — benchmarkar na Fase 0/5)

Valores de ordem de grandeza p/ CPU moderna s/ GPU, geração de tokens;
**não são garantia** — o hardware real da Fase 0 decide:

| CPU dedicado ao Ollama | Geração estimada | Latência típica de resposta do agente* |
|---|---|---|
| 4 threads | ~3–6 tok/s | 1–3 min (só homologação) |
| 8 threads | ~8–15 tok/s | ~20–60 s (operador assistido) |
| 16 threads | ~15–25 tok/s (retorno diminishing: banda de memória) | ~10–30 s |

\* Prompt de sistema + 1–2 chamadas de tool MCP + resposta de ~300 tokens.
O modo **thinking** do Qwen3 adiciona tokens invisíveis e latência: para o
agente de tools, desligá-lo na chamada (config do runner/provider) após
homologar — é o maior ganho de latência sem trocar o modelo.

### 3.4 Orçamento de coexistência no host de referência (perfil B, 16 GB)

| Consumidor | Teto/orçamento |
|---|---|
| SO + Docker (margem) | ~2 GB |
| Postgres NOC + Postgres Zabbix | ~2 GB cada (SPEC-01 §1.4) |
| Zabbix server + Grafana + Prometheus/Blackbox | ~2 + 1 + 1 GB |
| Backend + frontend + nginx + Redis | ~2,5 GB somados |
| **Ollama + KV-cache** | **cap 8 GB** (compose atual) — residentes ~7 GB @8192 |
| Folga/swap agressivo | restante (~0,5 GB: **apertado — daí o perfil C recomendado**) |

Verificação obrigatória na Fase 5 (benchmark mínimo): 1º token, tok/s,
RSS do container e RAM livre do host sob as 5 perguntas-padrão (P1 abertos,
saúde do link, histórico de equipamento, resumo de plantão, pergunta sem
resposta nos dados) — com Zabbix coletando CPU/RAM do host ao mesmo tempo.
Se o host real for o perfil B, o ctx inicial prudente é **4096** (não 8192)
e o `num_ctx` do Modelfile/`OLLAMA_CONTEXT_LENGTH` acompanha o benchmark.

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

## 10. Arquitetura alternativa: KVM para a IA × Docker para o sistema

Separar em **duas fronteiras de isolamento no mesmo host físico**: o SISNOC
continua em Docker (como hoje); a IA roda numa **VM Linux (QEMU/KVM +
libvirt)** com kernel, disco, rede e ciclo de vida próprios. Artefatos
prontos: `infra/kvm/sisnoc-ai-vm.xml` e `infra/kvm/cloud-init/`.

### 10.1 Comparativo honesto

| Critério | Docker (desenho atual §1–9) | **KVM (IA) + Docker (SISNOC)** | Servidor físico separado p/ IA |
|---|---|---|---|
| Isolamento | Namespaces/cgroups (kernel compartilhado) | **Kernel próprio**: crash/patch da IA não toca o stack | Máximo (hardware próprio) |
| Noisy-neighbor | Tetos via `mem_limit`/CPU; contenção possível sob pico | **vCPU pinadas + RAM dedicada** (sem overcommit recomendado) | Total |
| GPU | `--gpus` compartilhável com o host | **Passthrough VFIO** (placa dedicada à VM, desempenho ~nativo) | Nativa |
| Egress/offline | Rede `internal` do Docker | **Sem rota padrão no guest** + UFW do guest (2 defesas independentes) | Firewall próprio |
| Snapshot/backup | Volume de modelos (tar) | **Snapshot qcow2 pré-update + rollback em minutos** | Imagem do SO |
| Overhead | ~0 | Baixo (virtio; kernel+cache do guest ~0,5 GB) | Nenhum |
| Complexidade operacional | Baixa (1 stack) | **Média-alta**: 2º SO p/ patchar, cloud-init, libvirt, depuração em camada extra | Alta (mais um servidor) |
| Quando escolher | **Padrão do projeto (MVP)** | Conformidade/isolamento forte, GPU dedicada, contenção observada | Só com hardware sobrando e equipe dedicada |

**Recomendação:** manter Docker como padrão; adotar KVM quando (a) houver
exigência formal de segregação da IA, (b) a GPU precisar ser exclusiva via
passthrough, ou (c) o benchmark da Fase 5 mostrar contenção do Ollama sobre
Zabbix/Postgres no perfil B. KVM não melhora a qualidade do modelo — compra
isolamento, não inteligência.

### 10.2 Desenho recomendado (quando adotar)

```text
HOST Ubuntu (KVM/libvirt)
├── Docker (SISNOC): nginx/frontend/backend/postgres/redis/zabbix/grafana…
│     └── agent-runner (futuro, §6B) na rede externa 'br-ai' @ 10.77.0.20
└── VM sisnoc-ai (Ubuntu 24.04 + Ollama systemd, SEM Docker dentro)
      └── 10.77.0.10:11434 (bind no IP interno; UFW: so .20 e SSH so do host .1)
Bridge do host: br-ai 10.77.0.1/24 — SEM forwarding/NAT p/ fora.
Admin: SSH via host (jump) ou `virsh console sisnoc-ai`. Modelos: disco
qcow2 da VM (snapshot antes de qualquer troca) + Modelfile versionado.
```

- **Rede:** guest com IP estático na `br-ai` e **sem gateway**
  (`infra/kvm/cloud-init/network-config.yaml`) — sem rota padrão, o egress
  nem existe; o UFW do guest é a segunda camada. O runner (container na
  rede Docker externa que usa a mesma bridge) é o único cliente do 11434.
- **CPU/RAM:** XML com `host-passthrough`, vCPUs **pinadas** em threads
  reservados (fora do conjunto do Docker/Zabbix) e memória fixa
  (12 GiB no template; balloon presente mas sem overcommit planejado).
- **GPU (opcional):** `hostdev` VFIO comentado no XML — exige GPU dedicada
  (sai do host), grupos IOMMU conferidos na Fase 0 e driver dentro do guest.

### 10.3 Sizing do host com KVM (soma das duas metades)

O host precisa comportar **os dois** orçamentos (§3) sem disputa:

| Fatia | vCPU / threads | RAM |
|---|---|---|
| Host/SO + Docker SISNOC (perfil B/C) | 8 | ~12–16 GB |
| VM sisnoc-ai (`qwen3:8b` ctx 8192, ~7,4 GB residentes + kernel/cache do guest) | 8 pinadas | **12 GiB** (mínimo absoluto 8 GiB, ctx 4096) |
| **Host total recomendado p/ KVM** | **16 threads** | **32 GB** (16 GB só comporta o perfil B *sem* KVM confortável) |

Disco: ≥60 GB (qcow2 fino) só p/ a VM, somados aos volumes do stack —
planejar ≥200 GB SSD no host. Hugepages são opcionais (memória fixa já
elimina a disputa; hugepages só se o benchmark justificar).

### 10.4 Provisionamento (resumo executável)

1. Host: `apt install qemu-kvm libvirt-daemon-system libvirt-clients bridge-utils virtiofsd`; conferir `/dev/kvm` e grupos IOMMU (`ls /sys/kernel/iommu_groups`); criar a bridge `br-ai` 10.77.0.1/24 **sem** forwarding.
2. Imagem Ubuntu 24.04 (cloud image oficial) + `virt-install`/`virsh define infra/kvm/sisnoc-ai-vm.xml` com a seed do `infra/kvm/cloud-init/` (usuário `sisnoc`, chave SSH do admin, `qemu-guest-agent`, UFW, override systemd do Ollama já escritos).
3. Ollama no guest: **com rede na janela de provisionamento** → instalador oficial; **air-gap** → copiar o tarball oficial `ollama-linux-amd64` da staging p/ `/usr/local/lib/ollama` + link em `/usr/local/bin/ollama`, unit systemd do projeto, `systemctl enable --now ollama` (nunca depender de `curl | sh` sem rede).
4. Modelo: mesmos caminhos 4A/4B, mas **dentro do guest** (`ollama pull qwen3:8b` → `ollama create sisnoc-noc -f Modelfile.sisnoc`); snapshot `virsh snapshot-create-as sisnoc-ai pre-ollama` antes/depois.
5. Rede Docker: declarar a rede externa da bridge no compose futuro do runner (`external: true`, nome `br-ai`, sub-rede 10.77.0.0/24) e fixar o IP do runner em 10.77.0.20.

### 10.5 Aceitação adicional (somando à §7)

- [ ] De dentro do guest, qualquer tentativa de egress falha (sem rota) **e** o UFW nega o que não for 10.77.0.20→11434 / 10.77.0.1→22.
- [ ] Derrubar/resetar a VM (`virsh destroy` + start) não afeta containers do SISNOC; remover o Ollama idem.
- [ ] Snapshot criado e restaurado (rollback de modelo/update em minutos).
- [ ] Benchmark lado a lado (docker × KVM, mesmas 5 perguntas): delta de latência registrado — se a contenção sumir, o KVM se paga; se não, documentar e manter Docker.
