#!/usr/bin/env bash
# Inventario SOMENTE-LEITURA do host (Fase 0 — especificacao §14 + Anexo A).
# Nao altera servicos, discos, RAID, rede ou bancos. Sem sudo interativo:
# comandos que exigem privilegio sao pulados (com nota) se sudo nao-colaborativo falhar.
#
# Uso: scripts/inventario-host.sh [arquivo-saida]
# Padrao: docs/inventario-<AAAA-MM-DD>.txt
set -u

OUT="${1:-docs/inventario-$(date +%F).txt}"
mkdir -p "$(dirname "$OUT")"

{
  echo "=== INVENTARIO NOC (Fase 0) ==="
  echo "data_utc: $(date -u +%FT%TZ)"
  echo "host: $(hostname -f 2>/dev/null || hostname)"
  echo "usuario: $(id -un)"
  echo

  run() {
    echo "--- $*"
    "$@" 2>&1 || echo "[indisponivel ou sem permissao]"
    echo
  }

  echo "=== PROCESSADOR ==="; run lscpu
  echo "=== MEMORIA ==="; run free -h
  echo "=== DISCOS ==="; run lsblk -o NAME,SIZE,TYPE,MODEL,FSTYPE,MOUNTPOINTS
  echo "=== ARMAZENAMENTO ==="; run df -hT
  echo "=== DOCKER ==="; run docker --version; run docker compose version
  echo "=== SISTEMA ==="; run cat /etc/os-release

  echo "=== CONTAINERS ==="; run docker ps -a
  echo "=== REDES DOCKER ==="; run docker network ls
  echo "=== VOLUMES DOCKER ==="; run docker volume ls
  echo "=== PORTAS EM ESCUTA ==="; run ss -lntup
  echo "=== SERVICOS EM EXECUCAO ==="; run systemctl list-units --type=service --state=running --no-pager

  echo "=== REDE (IPs/rotas) ==="; run ip -br addr; run ip route
  echo "=== FIREWALL ==="; run ufw status verbose; run nft list ruleset

  echo "=== RAID (md) ==="; run cat /proc/mdstat
  echo "=== SMART (scan, somente leitura) ==="
  if command -v smartctl >/dev/null 2>&1; then
    run smartctl --scan
  else
    echo "[smartctl nao instalado — instalar smartmontools na Fase 3]"
    echo
  fi

  echo "=== FIM (nenhuma alteracao executada) ==="
} > "$OUT" 2>&1

echo "Inventario salvo em: $OUT"
