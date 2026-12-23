#!/usr/bin/env bash
# SOMENTE LEITURA (smartctl -H). Uso:
#   noc-smart.sh failing        -> 1 se algum disco reportar FAILED, 0 caso contrario
#   noc-smart.sh health <disco> -> linha "SMART Health Status" do disco (ex.: /dev/sda)
# Requer smartmontools. Sem smartctl: failing=0 documentado no template (item
# noc.smart.failing) — a Fase 3 valida a presenca do pacote no inventario.
set -u

if ! command -v smartctl >/dev/null 2>&1; then
  case "${1:-failing}" in
    failing) echo 0 ;;
    health) echo "unknown (smartctl ausente)" ;;
    *) echo "usage: $0 failing|health [disco]" >&2; exit 2 ;;
  esac
  exit 0
fi

case "${1:-failing}" in
  failing)
    found=0
    for dev in $(smartctl --scan 2>/dev/null | awk '{print $1}'); do
      out="$(smartctl -H "$dev" 2>/dev/null || true)"
      case "$out" in
        *FAILED*|*failing*) found=1 ;;
      esac
    done
    echo "$found"
    ;;
  health)
    dev="${2:-}"
    if [ -z "$dev" ]; then echo "usage: $0 health <disco>" >&2; exit 2; fi
    smartctl -H "$dev" 2>/dev/null | grep -i "SMART Health Status" || echo "unknown"
    ;;
  *)
    echo "usage: $0 failing|health [disco]" >&2
    exit 2
    ;;
esac
