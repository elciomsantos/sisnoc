#!/usr/bin/env python3
"""Valida o CSV de rastreamento de hosts (Fase 0 -> Fase 2/3).

Colunas obrigatorias:
  name,hostname,ip,type,zabbix_group,zabbix_template,location,source,external_ref,notes

`type`, `zabbix_group`, `zabbix_template` e `source` podem ficar vazios
quando `name`/`ip` estao preenchidos: o importador aplica os padroes por tipo
abaixo. Erros (exit 1) bloqueiam; avisos apenas orientam a classificacao.

Uso:
  python3 scripts/validar_hosts.py docs/hosts.csv [--json-out plano.json]
"""
from __future__ import annotations

import argparse
import csv
import ipaddress
import json
import re
import sys

COLUMNS = [
    "name", "hostname", "ip", "type", "zabbix_group", "zabbix_template",
    "location", "source", "external_ref", "notes",
]

# type -> (grupo Zabbix, template Zabbix, fonte padrao)
TYPE_DEFAULTS: dict[str, tuple[str, str, str]] = {
    "server-linux": ("NOC/Servers", "NOC Linux Server", "agent"),
    "server-windows": ("NOC/Servers", "NOC Windows Server", "agent"),
    "switch": ("NOC/Network", "NOC Switch SNMP", "snmp"),
    "digifort-camera-server": ("NOC/Security", "NOC Digifort Server", "agent"),
    "digifort-alarm-server": ("NOC/Security", "NOC Digifort Server", "agent"),
    "camera": ("NOC/Security", "NOC Camera HTTP", "icmp"),
    "dvr": ("NOC/Security", "NOC DVR NVR", "icmp"),
    "link": ("NOC/Links", "NOC Link", "icmp"),
    "database": ("NOC/Databases", "NOC Database", "agent"),
    "service": ("NOC/Servers", "", "blackbox"),
    "other": ("NOC/Imported", "", "icmp"),
}

SOURCES = {"agent", "snmp", "icmp", "blackbox", "digifort-api", "none"}
HOSTNAME_RE = re.compile(r"^(?=.{1,253}$)[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"
                         r"(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$")


def apply_defaults(row: dict[str, str]) -> dict[str, str]:
    """Preenche grupo/template/fonte a partir do tipo, quando vazios."""
    out = {col: (row.get(col) or "").strip() for col in COLUMNS}
    group, template, source = TYPE_DEFAULTS.get(out["type"], ("", "", ""))
    out["zabbix_group"] = out["zabbix_group"] or group or "NOC/Imported"
    out["zabbix_template"] = out["zabbix_template"] or template
    out["source"] = out["source"] or source or "icmp"
    return out


def validate_rows(raw_rows: list[dict[str, str]]) -> tuple[list[str], list[str], list[dict[str, str]]]:
    errors: list[str] = []
    warnings: list[str] = []
    rows: list[dict[str, str]] = []
    seen: dict[str, int] = {}

    for idx, raw in enumerate(raw_rows, start=2):  # linha 1 = cabecalho
        row = apply_defaults(raw)
        label = f"linha {idx} ({row['name'] or row['ip'] or '?'})"

        if not row["name"]:
            errors.append(f"{label}: 'name' obrigatorio")
        if not row["ip"]:
            errors.append(f"{label}: 'ip' obrigatorio")
        else:
            try:
                ipaddress.ip_address(row["ip"])
            except ValueError:
                errors.append(f"{label}: ip invalido: {row['ip']}")
        if row["hostname"] and not HOSTNAME_RE.match(row["hostname"]):
            warnings.append(f"{label}: hostname suspeito: {row['hostname']}")
        if row["type"] and row["type"] not in TYPE_DEFAULTS:
            errors.append(f"{label}: type desconhecido: {row['type']} "
                          f"(use um de {sorted(TYPE_DEFAULTS)})")
        if not row["type"]:
            warnings.append(f"{label}: 'type' vazio — classificar manualmente antes de importar")
        if row["source"] not in SOURCES:
            errors.append(f"{label}: source invalida: {row['source']} (use {sorted(SOURCES)})")
        if row["type"] in ("camera", "dvr") and row["source"] == "digifort-api" and not row["external_ref"]:
            warnings.append(f"{label}: camera/dvr via API Digifort sem external_ref (id no Digifort)")

        for field in ("name", "ip", "hostname"):
            value = row[field]
            if value:
                key = f"{field}={value.lower()}"
                if key in seen:
                    errors.append(f"{label}: duplicado {key} (ja na linha {seen[key]})")
                else:
                    seen[key] = idx
        rows.append(row)

    return errors, warnings, rows


def load_and_validate(path: str) -> tuple[list[str], list[str], list[dict[str, str]]]:
    with open(path, newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        if reader.fieldnames is None:
            return [f"{path}: arquivo vazio ou sem cabecalho"], [], []
        missing = [c for c in COLUMNS if c not in reader.fieldnames]
        if missing:
            return [f"{path}: colunas ausentes: {missing}"], [], []
        raw_rows = [dict(r) for r in reader if any((v or '').strip() for v in r.values() if v is not None)]
    if not raw_rows:
        return [f"{path}: nenhum host (so cabecalho)"], [], []
    return validate_rows(raw_rows)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path")
    parser.add_argument("--json-out", help="Grava os hosts normalizados (com padroes) em JSON")
    args = parser.parse_args()

    errors, warnings, rows = load_and_validate(args.csv_path)
    for warning in warnings:
        print(f"AVISO: {warning}")
    for error in errors:
        print(f"ERRO: {error}", file=sys.stderr)

    if errors:
        print(f"Invalidado: {len(errors)} erro(s), {len(warnings)} aviso(s).", file=sys.stderr)
        return 1

    by_type: dict[str, int] = {}
    for row in rows:
        by_type[row["type"] or "(sem tipo)"] = by_type.get(row["type"] or "(sem tipo)", 0) + 1
    print(f"OK: {len(rows)} host(s) valido(s); {len(warnings)} aviso(s). Por tipo: {by_type}")

    if args.json_out:
        with open(args.json_out, "w", encoding="utf-8") as fh:
            json.dump(rows, fh, indent=2, ensure_ascii=False)
        print(f"Normalizados em: {args.json_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
