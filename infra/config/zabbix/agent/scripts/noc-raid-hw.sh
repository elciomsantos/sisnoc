#!/usr/bin/env bash
# SOMENTE LEITURA. Estado de RAID de hardware OEM (Dell/HP/Lenovo) via
# ferramenta do fabricante presente no host. Sem a ferramenta: "unknown"
# (a Fase 3 decide por modelo de controlador — nunca inventar comando).
set -u

case "${1:-status}" in
  status)
    if command -v omreport >/dev/null 2>&1; then
      # Dell OpenManage: linhas de controladores virtuais (somente leitura)
      omreport storage vdisk 2>/dev/null | grep -iE "status|degraded|failed|online" | head -n 20 || echo "unknown"
    elif command -v ssacli >/dev/null 2>&1; then
      # HPE SSA: listar controladores (somente leitura)
      ssacli ctrl all show status 2>/dev/null | head -n 20 || echo "unknown"
    elif command -v storcli >/dev/null 2>&1; then
      # Broadcom/MegaRAID
      storcli /call show 2>/dev/null | grep -iE "status|degraded|optimal|failed" | head -n 20 || echo "unknown"
    else
      echo "unknown (sem ferramenta OEM de RAID neste host)"
    fi
    ;;
  *)
    echo "usage: $0 status" >&2
    exit 2
    ;;
esac
