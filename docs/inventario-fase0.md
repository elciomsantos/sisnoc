# Inventario — Fase 0 (template)

> Preencher no host-alvo **sem alterar nada**. Salvar a saida bruta em
> `docs/inventario-<AAAA-MM-DD>.txt` (este arquivo e so o roteiro).
> Nenhum segredo/credencial neste documento.

## Host Ubuntu (especificacao §14 + Anexo A de modelos)

```bash
lscpu; free -h
lsblk -o NAME,SIZE,TYPE,MODEL,FSTYPE,MOUNTPOINTS
df -hT
cat /etc/os-release
docker --version; docker compose version
systemctl list-units --type=service --state=running
docker ps -a; docker network ls; docker volume ls
sudo ss -lntup
ip -br addr; ip route
sudo ufw status verbose || sudo nft list ruleset
sudo smartctl --scan
cat /proc/mdstat
```

## Digifort 7.4.1

- [ ] Servidores que atendem as 800 cameras: hosts, versao/build, SO, recursos
- [ ] Servidor Digifort dedicado as centrais de alarmes: host, servicos
- [ ] Distribuicao de cameras por servidor/site; centrais por servidor
- [ ] Interface disponivel: SDK/API (manual do build?), Global Events/HTTP, licencas
- [ ] Limites de consulta/polling e portas habilitadas

## Rede

- [ ] Topologia/VLANs/rotas/ACLs para agentes, SNMPv3, Zabbix e NOC
- [ ] Switches/links (2+ destinos de referencia), SGBDs e versoes

## Sistemas externos (matriz por sistema: dono + interface real)

| Sistema | Dono tecnico | Interface (API/webhook/metrics/so disponibilidade) | Credencial de teste |
|---|---|---|---|
| SIGAV | | | |
| SIGMON | | | |
| SICAV | | | |

## Decisoes pendentes da Fase 0/1

- [ ] CPU/RAM/disco finais (SSD p/ bancos?) — sai o preliminar 8 vCPU/16 GB?
- [ ] Dominio/TLS (CA interna ok?), destino de backup externo, RPO/RTO
- [ ] Retencao de eventos/metricas/logs; estimativa NVPS do Zabbix
- [ ] Severidade/escalonamento e canais de notificacao (decisao D8)
