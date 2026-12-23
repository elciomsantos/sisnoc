# Rastreamento de hosts — runbook (deixar pronto, executar na Fase 0/2)

Objetivo: quando chegar a hora, **descobrir → classificar → validar →
importar** todos os hosts monitoraveis sem improvisar nem tocar nos
servicos existentes. Nada abaixo roda automaticamente: cada etapa e manual
e autorizada pela operacao.

## 0. Pre-condicoes (Fase 0/1)

- [ ] CIDRs/VLANs **autorizados por escrito** para descoberta (nunca varrer
      rede sem autorizacao; janelas e taxa conservadoras).
- [ ] Zabbix no ar (Fase 2: `infra/compose`, ver `pnpm infra:config`) e
      templates de `infra/config/zabbix/templates/` importados.
- [ ] Token de servico da Zabbix API (`svc-noc-api`) disponivel **so** via
      variavel de ambiente `ZBX_API_TOKEN` (nunca no CSV/Git).
- [ ] Mapa Digifort conhecido: quais servidores atendem as 800 cameras e
      qual servidor dedicado atende as centrais de alarme (Fase 0).

## 1. Inventario do host do NOC (somente leitura)

```bash
scripts/inventario-host.sh            # -> docs/inventario-<data>.txt
```

## 2. Descoberta conservadora na rede autorizada

```bash
python3 scripts/descobrir_hosts.py 192.168.0.0/24 --out docs/descobertos.csv
```

Metodo: ICMP + fallback TCP 443/80/22, DNS reverso, MAC da tabela ARP.
Saida ja vem no formato do CSV de rastreamento, com tipo em branco.

## 3. Classificar e validar

Copie `docs/descobertos.csv` (ou `examples/hosts-exemplo.csv` como modelo)
para `docs/hosts.csv` e preencha `name`, `type` e, quando aplicavel,
`location`, `source`, `external_ref` (ex.: codigo da camera no Digifort):

```bash
python3 scripts/validar_hosts.py docs/hosts.csv
```

Tipos aceitos e padroes (grupo/template/fonte): ver `TYPE_DEFAULTS` em
`scripts/validar_hosts.py` e a tabela em
`infra/config/zabbix/templates/README.md`. Digifort de cameras e de
alarmes sao hosts separados (`digifort-camera-server` /
`digifort-alarm-server`).

## 4. Dry-run da importacao (nao chama a API)

```bash
python3 scripts/importar_hosts.py docs/hosts.csv --out docs/plano-importacao.json
```

Revise o plano: hosts Zabbix (grupo, template, interface agent 10050 ou
SNMP 161) e payloads de equipamento do NOC para a Fase 5.

## 5. Aplicar no Zabbix (idempotente, sem apagar nada)

```bash
ZBX_API_TOKEN='<token svc-noc-api>' python3 scripts/importar_hosts.py docs/hosts.csv \
  --apply --zabbix-url http://<zabbix-web>/api_jsonrpc.php
```

Comportamento: `host.get` por nome → `host.create` ou `host.update`
(reaproveitando `interfaceid` existente — re-apply e idempotente, testado);
grupos de host `NOC/*` ausentes sao criados, templates sao resolvidos por
nome (importe-os antes, Fase 2/3). Para switches, defina
`ZBX_SNMP_COMMUNITY` so no ambiente do apply (a community nunca vai ao
CSV/plano; Fase 1: migrar para SNMPv3). Falhas por host sao reportadas e
nao param o lote. **Nunca** usar delete neste fluxo.

## 6. Conferir a coleta antes de dar por rastreado

Para uma amostra de cada tipo (servidor Linux/Windows, switch, Digifort,
link, banco):

- [ ] `agent.ping`/`icmpping` respondem; CPU/RAM/disco chegam em Latest data
- [ ] SNMPv3 le as OIDs do switch; SNMPv2c apenas com VLAN+ACL documentadas
- [ ] Servidores Digifort: host/servico saudaveis; cameras/alarmes marcados
      conforme homologacao da Fase 4 (sem prometer estado nao homologado)
- [ ] RAID/SMART: instalar UserParameters de `infra/config/zabbix/agent/`
      (scripts somente-leitura + sudoers minimo) so nos hosts Linux de
      infraestrutura; testar `noc.mdraid.degraded`/`noc.smart.failing`
- [ ] Triggers de teste disparando (derrubar servico de_vm de teste, nao de producao)

## 7. Rollback

Desativar (nao apagar) os hosts criados na interface/API do Zabbix
(`status=1`) e restaurar o estado anterior dos templates a partir do
arquivo importado. O plano em `docs/plano-importacao.json` lista exatamente
o que foi aplicado.

## 8. Criterio de pronto do rastreamento (por lote)

Contagem do CSV (apos validacao) == hosts nos grupos `NOC/*` do Zabbix,
com coleta comprovada na amostra do passo 6 e excecoes registradas
(host sem agente possivel, switch sem SNMP, etc. com plano de mitigacao
ICMP/Blackbox aprovado).
