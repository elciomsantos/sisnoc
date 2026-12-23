#!/usr/bin/env python3
"""Smoke e2e da API NOC (Fase 5) — usa somente a API publica.

Uso (API no ar + seed rodado):
  python3 scripts/smoke_api.py [BASE_URL]
Variaveis: ADMIN_USER/ADMIN_PASS, OPERATOR_USER/OPERATOR_PASS,
VIEWER_USER/VIEWER_PASS (padroes de DEV do seed).

Cobre: health, login, ingestao idempotente, dedup de incidente,
transicoes (ack/resolve/close), RBAC (viewer nao executa), historico,
auditoria, paineis e metricas.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
RUN = str(int(time.time()))  # externalId/titulo unicos por execucao
ADMIN = ({"username": "admin", "password": "sisnoc-admin-dev"},)
results: list[tuple[bool, str]] = []


def call(method: str, path: str, body=None, token: str | None = None):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Content-Type": "application/json",
            **({"Authorization": f"Bearer {token}"} if token else {}),
        },
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode() or "null")
    except urllib.error.HTTPError as exc:
        try:
            return exc.code, json.loads(exc.read().decode() or "null")
        except json.JSONDecodeError:
            return exc.code, None


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((ok, name))
    print(f"{'PASS' if ok else 'FAIL'}  {name}{'  ' + detail if detail else ''}")


def login(user: str, password: str) -> str:
    status, body = call("POST", "/api/v1/auth/login", {"username": user, "password": password})
    if status != 200 or not body or "accessToken" not in body:
        raise SystemExit(f"login de {user} falhou: HTTP {status} {body}")
    return body["accessToken"]


def main() -> int:
    status, body = call("GET", "/health/live")
    check("health/live", status == 200 and body.get("status") == "ok")

    status, body = call("GET", "/health/ready")
    check("health/ready (postgres+redis)", status == 200 and body.get("status") == "ready",
          f"checks={body.get('checks') if body else None}")

    admin = login("admin", "sisnoc-admin-dev")
    operator = login("operador1", "sisnoc-operator-dev")
    viewer = login("visualizador1", "sisnoc-viewer-dev")
    check("login dos 3 papeis", True)

    status, body = call("GET", "/api/v1/auth/me", token=viewer)
    check("auth/me", status == 200 and body.get("role") == "viewer", str(body.get("username")))

    # 401 sem token
    status, _ = call("GET", "/api/v1/incidents")
    check("401 sem token", status == 401)

    event = {
        "source": "zabbix",
        "externalId": f"zbx-e2e-{RUN}",
        "eventTime": "2026-12-23T12:00:00Z",
        "severity": "P1",
        "category": "availability",
        "title": f"Servidor de cameras indisponivel (e2e {RUN})",
        "description": "ICMP sem resposta por 3 ciclos",
        "equipmentExternalRef": "zabbix:10084",
        "payload": {"triggerId": "e2e"},
    }
    status, body = call("POST", "/api/v1/events/ingest", event, token=operator)
    ok = status == 200 and body.get("received") is True and body.get("duplicated") is None
    check("ingest 1o evento -> incidente", ok, f"incident={body.get('incidentId')}")
    incident_id = body.get("incidentId")

    status, body = call("POST", "/api/v1/events/ingest", event, token=operator)
    check("ingest duplicado -> duplicated:true",
          status == 200 and body.get("duplicated") is True)

    status, body = call("GET", "/api/v1/incidents?status=open", token=admin)
    items = body.get("items", []) if body else []
    check("incidente aberto listado", status == 200 and
          any(i["id"] == incident_id for i in items))

    status, body = call("POST", "/api/v1/incidents", {
        "title": "Incidente manual e2e", "severity": "P3",
        "description": "aberto pelo smoke"}, token=operator)
    check("criacao manual (operator)", status == 201 and body.get("status") == "open",
          f"HTTP {status}")
    manual_id = body.get("id") if isinstance(body, dict) else None

    status, body = call("POST", f"/api/v1/incidents/{incident_id}/ack", {}, token=viewer)
    check("RBAC: viewer nao faz ack (403)", status == 403)

    status, body = call("POST", f"/api/v1/incidents/{incident_id}/resolve", {}, token=operator)
    check("resolve sem ack anterior permitido (open->resolved)", status == 201 or status == 200,
          f"HTTP {status}")

    status, body = call("POST", f"/api/v1/incidents/{incident_id}/close", {}, token=operator)
    check("close exige comentario (400)", status == 400)

    status, body = call("POST", f"/api/v1/incidents/{incident_id}/close",
                        {"comment": "encerrado pelo smoke"}, token=operator)
    check("close com comentario", status in (200, 201) and body.get("status") == "closed")

    status, body = call("GET", f"/api/v1/incidents/{incident_id}", token=viewer)
    history_actions = [h.get("action") for h in (body.get("history") or [])]
    check("historico completo (created/ack?/resolve/close)",
          status == 200 and "created" in history_actions and "close" in history_actions,
          str(history_actions))

    status, body = call("GET", f"/api/v1/incidents/{incident_id}/history?page=1", token=admin)
    check("history endpoint paginado", status == 200 and body.get("total", 0) >= 2)

    status, body = call("GET", "/api/v1/audit-logs", token=admin)
    check("auditoria registra mutacoes", status == 200 and body.get("total", 0) >= 3,
          f"total={body.get('total') if body else None}")

    status, body = call("GET", "/api/v1/metrics/overview", token=admin)
    check("metrics/overview", status == 200 and body.get("equipmentTotal", 0) >= 1, str(body))

    status, body = call("GET", "/api/v1/panels/infra", token=admin)
    check("panels/infra", status == 200 and isinstance(body.get("servers"), list))

    status, body = call("GET", "/api/v1/panels/security", token=admin)
    check("panels/security", status == 200 and isinstance(body.get("alarms"), list))

    status, body = call("GET", "/api/v1/equipment?type=camera", token=viewer)
    check("equipment filtro por tipo (viewer le)", status == 200 and body.get("total", 0) >= 1)

    if incident_id and manual_id:
        status, body = call("POST", f"/api/v1/incidents/{manual_id}/ack", {}, token=operator)
        check("ack apos abrir manual", status in (200, 201))

    failed = [name for ok, name in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} PASS")
    if failed:
        print("FALHAS:", failed)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
