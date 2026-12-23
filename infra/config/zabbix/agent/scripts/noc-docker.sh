#!/usr/bin/env bash
# SOMENTE LEITURA. Uso:
#   noc-docker.sh count -> numero de containers (docker ps -q | wc -l)
#   noc-docker.sh ps    -> nomes dos containers (uma linha, separado por virgula)
set -u

if ! command -v docker >/dev/null 2>&1; then
  case "${1:-count}" in
    count) echo 0 ;;
    ps) echo "" ;;
    *) echo "usage: $0 count|ps" >&2; exit 2 ;;
  esac
  exit 0
fi

case "${1:-count}" in
  count) docker ps -q 2>/dev/null | wc -l ;;
  ps) docker ps --format '{{.Names}}' 2>/dev/null | paste -sd, - ;;
  *)
    echo "usage: $0 count|ps" >&2
    exit 2
    ;;
esac
