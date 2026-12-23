#!/usr/bin/env python3
"""Importa hosts (CSV validado) para o Zabbix — dry-run por padrao.

Fluxo previsto (Fases 2/3): Zabbix no ar pelo compose -> templates importados
de infra/config/zabbix/templates/ -> este script cria/atualiza hosts
(idempotente por nome tecnico) ligando grupo + template. NUNCA apaga hosts;
rollback = desativar no Zabbix (host.update status=1) manualmente.

Uso:
  # Plano (nao chama a API):
  python3 scripts/importar_hosts.py hosts.csv
  python3 scripts/importar_hosts.py hosts.csv --out plano-importacao.json

  # Aplicar (token de servico Zabbix na variavel de ambiente):
  ZBX_API_TOKEN=... python3 scripts/importar_hosts.py hosts.csv \
      --apply --zabbix-url http://localhost:8080/api_jsonrpc.php

O plano inclui tambem os payloads de equipamento do NOC (Fase 5:
POST /api/v1/equipment), com external_ref "zabbix:<hostid>" apos o apply.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "validar_hosts", Path(__file__).with_name("validar_hosts.py"))
validar = importlib.util.module_from_spec(_spec)
assert _spec.loader is not None
_spec.loader.exec_module(validar)

INTERFACE_TYPE = {"agent": 1, "snmp": 2, "icmp": 1, "blackbox": 1, "digifort-api": 1, "none": 1}
INTERFACE_PORT = {"snmp": "161"}


def zabbix_host_object(row: dict[str, str]) -> dict:
    ip = row["ip"]
    source = row["source"]
    iface = {
        "type": INTERFACE_TYPE.get(source, 1),
        "main": 1,
        "useip": 1,
        "ip": ip,
        "dns": "",
        "port": INTERFACE_PORT.get(source, "10050"),
    }
    host: dict = {
        "host": row["name"],
        "name": row["name"],
        "interfaces": [iface],
        "groups": [{"name": row["zabbix_group"]}],
    }
    if row["hostname"]:
        iface["useip"] = 0
        iface["dns"] = row["hostname"]
    if row["zabbix_template"]:
        host["templates"] = [{"name": row["zabbix_template"]}]
    return host


def build_plan(rows: list[dict[str, str]]) -> dict:
    return {
        "zabbix_hosts": [zabbix_host_object(r) for r in rows],
        "noc_equipment_payloads": [
            {
                "name": r["name"],
                "hostname": r["hostname"] or None,
                "ipAddress": r["ip"],
                "type": r["type"] or None,
                # Fase 5: preencher com o hostid real apos o apply ("zabbix:<id>").
                "externalRef": f"digifort:{r['external_ref']}" if r["external_ref"] else None,
                "metadata": {"source": r["source"], "notes": r["notes"]},
            }
            for r in rows
        ],
    }


def zabbix_rpc(url: str, token: str, method: str, params: dict) -> object:
    payload = json.dumps({
        "jsonrpc": "2.0", "method": method, "params": params,
        "auth": token, "id": 1,
    }).encode()
    request = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = json.loads(response.read().decode())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Zabbix API inacessivel ({url}): {exc}") from exc
    if "error" in body:
        raise RuntimeError(f"Zabbix API {method}: {body['error']}")
    return body.get("result")


def _resolve_id(url: str, token: str, method: str, kind: str, name: str,
                create: bool = False) -> str:
    """API do Zabbix exige IDs: resolve nome -> id (criando o grupo se preciso)."""
    found = zabbix_rpc(url, token, method, {
        "output": ["groupid"] if kind == "group" else ["templateid"],
        "filter": {"name": [name]}})
    if found:
        return found[0]["groupid"] if kind == "group" else found[0]["templateid"]
    if create and kind == "group":
        created = zabbix_rpc(url, token, "hostgroup.create", {"name": name})
        return created["groupids"][0]
    raise RuntimeError(
        f"{kind} '{name}' nao encontrado — importe os templates de "
        f"infra/config/zabbix/templates/ antes (Fase 2/3).")


def _api_host_object(url: str, token: str, host: dict, cache: dict) -> dict:
    """Converte o plano (nomes legiveis) para o formato da API (IDs)."""
    api_host = {k: v for k, v in host.items() if k not in ("groups", "templates")}
    # SNMP exige details{} na API — a community NUNCA vai no plano/CSV:
    # lida de ZBX_SNMP_COMMUNITY somente no apply (Fase 1: preferir SNMPv3).
    for iface in api_host.get("interfaces", []):
        if iface.get("type") == 2:
            community = os.environ.get("ZBX_SNMP_COMMUNITY", "")
            if not community:
                raise RuntimeError(
                    "SNMP: defina ZBX_SNMP_COMMUNITY no ambiente (apply).")
            iface["details"] = {"version": 2, "community": community}
    resolved_groups = []
    for group in host.get("groups", []):
        gname = group["name"]
        if ("group", gname) not in cache:
            cache[("group", gname)] = _resolve_id(
                url, token, "hostgroup.get", "group", gname, create=True)
        resolved_groups.append({"groupid": cache[("group", gname)]})
    api_host["groups"] = resolved_groups
    if host.get("templates"):
        resolved_templates = []
        for tpl in host["templates"]:
            tname = tpl["name"]
            if ("template", tname) not in cache:
                cache[("template", tname)] = _resolve_id(
                    url, token, "template.get", "template", tname)
            resolved_templates.append({"templateid": cache[("template", tname)]})
        api_host["templates"] = resolved_templates
    return api_host


def apply_plan(url: str, token: str, plan: dict) -> tuple[int, list[str]]:
    applied = 0
    failures: list[str] = []
    cache: dict = {}
    for host in plan["zabbix_hosts"]:
        name = host["host"]
        try:
            api_host = _api_host_object(url, token, host, cache)
            existing = zabbix_rpc(url, token, "host.get", {
                "output": ["hostid", "host"],
                "selectInterfaces": ["interfaceid", "type", "ip", "port"],
                "filter": {"host": [name]}})
            if existing:
                api_host["hostid"] = existing[0]["hostid"]
                # Reusa interfaceid quando (type,ip,port) casa: sem isso o
                # update tenta substituir interface ligada a item e a API rejeita.
                known = {
                    (i["type"], i["ip"], i["port"]): i["interfaceid"]
                    for i in existing[0].get("interfaces", [])
                }
                for iface in api_host.get("interfaces", []):
                    key = (str(iface["type"]), iface["ip"], iface["port"])
                    if key in known:
                        iface["interfaceid"] = known[key]
                zabbix_rpc(url, token, "host.update", api_host)
            else:
                zabbix_rpc(url, token, "host.create", api_host)
            applied += 1
        except RuntimeError as exc:
            failures.append(f"{name}: {exc}")
    return applied, failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path")
    parser.add_argument("--apply", action="store_true",
                        help="Chama a Zabbix API (padrao: apenas dry-run/plano)")
    parser.add_argument("--zabbix-url", default=os.environ.get("ZBX_API_URL", ""))
    parser.add_argument("--token-env", default="ZBX_API_TOKEN",
                        help="Nome da env var com o token Zabbix (padrao: ZBX_API_TOKEN)")
    parser.add_argument("--out", help="Grava o plano JSON neste caminho")
    args = parser.parse_args()

    errors, _warnings, rows = validar.load_and_validate(args.csv_path)
    if errors:
        for error in errors:
            print(f"ERRO: {error}", file=sys.stderr)
        print("Corrija o CSV (scripts/validar_hosts.py) antes de importar.", file=sys.stderr)
        return 1

    plan = build_plan(rows)
    rendered = json.dumps(plan, indent=2, ensure_ascii=False)
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(rendered, encoding="utf-8")
        print(f"Plano gravado em {args.out} ({len(rows)} host(s)).")
    else:
        print(rendered)

    if not args.apply:
        print("Dry-run: nenhuma chamada feita. Para aplicar: --apply (ver docstring).")
        return 0

    if not args.zabbix_url:
        print("--apply requer --zabbix-url ou a env ZBX_API_URL.", file=sys.stderr)
        return 2
    token = os.environ.get(args.token_env, "")
    if not token:
        print(f"Token ausente: defina a env {args.token_env}.", file=sys.stderr)
        return 2

    applied, failures = apply_plan(args.zabbix_url, token, plan)
    print(f"Aplicados: {applied}/{len(rows)}")
    for failure in failures:
        print(f"FALHA: {failure}", file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
