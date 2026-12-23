# Templates Zabbix do NOC (SPEC-05 §5.2)

Exportações YAML (Zabbix 7.0) prontas para importar na Fase 2/3
(`Configuration → Templates → Import`, ou `configuration.import` via API).
**Validadas de verdade:** os 10 arquivos foram importados num Zabbix 7.0
descartavel (API) com 10/10 OK — formato `template_groups` do 7.0, triggers
aninhados nos itens, UUIDs v4 de 32 hex. Grupos de template `NOC/*` sao
criados pela regra `template_groups.createMissing`; os grupos de *hosts*
`NOC/*` sao criados/resolvidos pelo `scripts/importar_hosts.py` no apply.

| Arquivo | Template | `type` no hosts.csv | Pre-requisito / nota |
|---|---|---|---|
| `noc-linux-server.yaml` | NOC Linux Server | `server-linux` | Zabbix Agent 2 |
| `noc-windows-server.yaml` | NOC Windows Server | `server-windows` | Agent 2 Windows; macro `$WINDOWS_DRIVE` |
| `noc-switch-snmp.yaml` | NOC Switch SNMP | `switch` | SNMPv3 (v2c so VLAN+ACL); macro `$SNMP_IFINDEX` por interface |
| `noc-disk-raid-linux.yaml` | NOC Disk RAID Linux | *(combinar com server-linux)* | UserParameters de `../agent/` instalados; somente leitura |
| `noc-link.yaml` | NOC Link | `link` | Macros `$LINK_REF1/2`, `$LINK_DNS_NAME` = destinos reais (Fase 0) |
| `noc-camera-http.yaml` | NOC Camera HTTP | `camera` | Checks basicos; estado por canal so via Digifort homologado |
| `noc-dvr.yaml` | NOC DVR NVR | `dvr` | Item `noc.dvr.channels.status` e placeholder ate a Fase 4 |
| `noc-digifort-server.yaml` | NOC Digifort Server | `digifort-camera-server`, `digifort-alarm-server` | Homologacao separada por servidor (Fase 4); macro `$DIGIFORT_HTTP_PORT` |
| `noc-database.yaml` | NOC Database | `database` | Macro `$DB_PORT` por SGBD; metricas internas na Fase 3 |
| `noc-self.yaml` | NOC Self | *(host do proprio NOC)* | Camada interna; exige tambem check externo (SPEC-10) |

Notas:

- **Limiares sao ponto de partida da SPEC-05** — ajustar na Fase 3 com os
  testes de falha (falsos positivos) antes de valer notificacao real.
- O script `../agent/scripts/noc-raid-hw.sh` retorna `unknown` sem a
  ferramenta OEM do controlador presente — tratar o modelo real na Fase 0/3.
- Nenhum item executa acao corretiva (sem `remote commands`, sem scripts
  destrutivos). Revisar os UserParameters antes de distribuir aos hosts.
