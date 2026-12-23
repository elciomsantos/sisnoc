#!/usr/bin/env bash
# SOMENTE LEITURA. Uso (SPEC-05 §5.3):
#   noc-mdraid.sh degraded        -> 1 se algum array estiver degradado, 0 caso contrario
#   noc-mdraid.sh status <array>  -> linha do array em /proc/mdstat (ou "unknown")
set -u

MDSTAT="/proc/mdstat"

case "${1:-degraded}" in
  degraded)
    if [ ! -r "$MDSTAT" ]; then echo 0; exit 0; fi
    # "[U_]" / "[_U]" / "[UU]" com "_" indica disco faltante/degradado;
    # "(auto-readonly)" ou "degraded" explicito tambem contam.
    if grep -Eq '\[U_\]|\[_U\]|\(auto-readonly\)| degraded' "$MDSTAT"; then
      echo 1
    else
      echo 0
    fi
    ;;
  status)
    array="${2:-}"
    if [ -n "$array" ] && [ -r "$MDSTAT" ]; then
      grep -E "^${array} :" "$MDSTAT" | head -n 1 || echo "unknown"
    else
      echo "unknown"
    fi
    ;;
  *)
    echo "usage: $0 degraded|status [array]" >&2
    exit 2
    ;;
esac
