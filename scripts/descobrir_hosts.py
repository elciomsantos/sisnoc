#!/usr/bin/env python3
"""Descoberta conservadora de hosts vivos em CIDRs AUTORIZADOS (Fase 0).

Somente leitura: ICMP (ping) e, em fallback, TCP connect em portas padrao
(443/80/22). NUNCA usar em redes sem autorizacao explicita da operacao.

Uso:
  python3 scripts/descobrir_hosts.py 192.168.10.0/24 --out descobertos.csv

Saida CSV compativel com o template de rastreamento (scripts/validar_hosts.py),
com tipo/grupo/template em branco para classificacao manual posterior.
"""
from __future__ import annotations

import argparse
import csv
import socket
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from ipaddress import ip_network
from pathlib import Path

FALLBACK_PORTS = (443, 80, 22)
COLUMNS = [
    "name", "hostname", "ip", "type", "zabbix_group", "zabbix_template",
    "location", "source", "external_ref", "notes",
]


def ping_alive(ip: str, timeout_s: float) -> bool:
    wait = str(max(1, int(timeout_s)))
    try:
        result = subprocess.run(
            ["ping", "-c", "1", "-W", wait, ip],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=timeout_s + 2,
        )
        return result.returncode == 0
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return False


def tcp_alive(ip: str, timeout_s: float) -> int | None:
    for port in FALLBACK_PORTS:
        try:
            with socket.create_connection((ip, port), timeout=timeout_s):
                return port
        except OSError:
            continue
    return None


def neighbor_mac() -> dict[str, str]:
    macs: dict[str, str] = {}
    try:
        out = subprocess.run(
            ["ip", "neigh"], capture_output=True, text=True, timeout=10,
        ).stdout
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return macs
    for line in out.splitlines():
        parts = line.split()
        if len(parts) >= 5 and "lladdr" in parts:
            macs[parts[0]] = parts[parts.index("lladdr") + 1]
    return macs


def probe(ip: str, timeout_s: float) -> dict | None:
    if ping_alive(ip, timeout_s):
        method = "icmp"
    else:
        port = tcp_alive(ip, timeout_s)
        if port is None:
            return None
        method = f"tcp/{port}"
    try:
        hostname = socket.gethostbyname_ex(ip)[0]
    except (socket.gaierror, UnicodeError):
        hostname = ""
    return {"ip": ip, "hostname": hostname, "method": method}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cidrs", nargs="+", help="CIDRs autorizados, ex.: 192.168.10.0/24")
    parser.add_argument("--out", default="descobertos.csv")
    parser.add_argument("--timeout", type=float, default=1.0)
    parser.add_argument("--workers", type=int, default=64)
    args = parser.parse_args()

    print("ATENCAO: rode apenas em redes autorizadas pela operacao (Fase 0).",
          file=sys.stderr)

    hosts: list[str] = []
    for cidr in args.cidrs:
        network = ip_network(cidr, strict=False)
        hosts.extend(str(ip) for ip in network.hosts())

    macs = neighbor_mac()
    found: list[dict] = []
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        for result in pool.map(lambda ip: probe(ip, args.timeout), hosts):
            if result:
                found.append(result)

    now = datetime.now(timezone.utc).isoformat()
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=COLUMNS)
        writer.writeheader()
        for item in sorted(found, key=lambda r: r["ip"]):
            mac = macs.get(item["ip"], "")
            writer.writerow({
                "name": "", "hostname": item["hostname"], "ip": item["ip"],
                "type": "", "zabbix_group": "", "zabbix_template": "",
                "location": "", "source": "", "external_ref": "",
                "notes": f"descoberto={now} metodo={item['method']} mac={mac}",
            })

    print(f"{len(found)} host(s) vivo(s) de {len(hosts)} sondados -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
