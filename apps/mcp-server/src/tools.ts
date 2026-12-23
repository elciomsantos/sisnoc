import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { NocApiError, type NocClient } from "./noc-client.js";

const severitySchema = z
  .enum(["P1", "P2", "P3", "P4"])
  .describe("Severidade do incidente/evento");

const paginationSchema = {
  page: z.number().int().min(1).describe("Pagina (padrao da API: 1)").optional(),
  pageSize: z
    .number()
    .int()
    .min(1)
    .max(200)
    .describe("Itens por pagina (padrao 50, max 200)")
    .optional(),
};

type ToolResult =
  | { content: [{ type: "text"; text: string }]; isError?: boolean };

function textResult(data: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(error: unknown): ToolResult {
  const message =
    error instanceof NocApiError
      ? error.message
      : "Erro inesperado ao consultar a API NOC.";
  return { content: [{ type: "text", text: message }], isError: true };
}

async function run(call: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return textResult(await call());
  } catch (error) {
    return errorResult(error);
  }
}

/** Tools expostas pelo servidor. Todas somente-leitura (GET) — nunca escrevem no NOC. */
export const NOC_TOOL_NAMES = [
  "noc_health_status",
  "noc_list_incidents",
  "noc_get_incident",
  "noc_list_equipment",
  "noc_get_equipment_status",
  "noc_list_recent_events",
  "noc_get_tv_panel",
  "noc_get_overview_metrics",
] as const;

export function registerNocTools(server: McpServer, client: NocClient): void {
  server.registerTool(
    "noc_health_status",
    {
      description:
        "Saude da plataforma NOC (somente-leitura): readiness do backend e dependencias obrigatorias.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => run(() => client.get("/health/ready", undefined, { authRequired: false })),
  );

  server.registerTool(
    "noc_list_incidents",
    {
      description:
        "Lista incidentes do NOC (filtros: status, severity, equipment). Somente-leitura.",
      inputSchema: z.object({
        status: z
          .enum(["open", "acknowledged", "in_progress", "resolved", "closed"])
          .describe("Status do incidente")
          .optional(),
        severity: severitySchema.optional(),
        equipmentId: z.string().min(1).describe("UUID do equipamento").optional(),
        ...paginationSchema,
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ status, severity, equipmentId, page, pageSize }) =>
      run(() =>
        client.get("/api/v1/incidents", {
          status,
          severity,
          equipment: equipmentId,
          page,
          pageSize,
        }),
      ),
  );

  server.registerTool(
    "noc_get_incident",
    {
      description:
        "Detalhe de um incidente, incluindo historico/timeline. Somente-leitura.",
      inputSchema: z.object({
        id: z.string().min(1).describe("UUID do incidente"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) =>
      run(() => client.get(`/api/v1/incidents/${encodeURIComponent(id)}`)),
  );

  server.registerTool(
    "noc_list_equipment",
    {
      description:
        "Lista equipamentos monitorados (filtros: type, status, location, q). Somente-leitura.",
      inputSchema: z.object({
        type: z
          .string()
          .min(1)
          .describe("Tipo: server, camera, dvr, switch, link, db, service...")
          .optional(),
        status: z
          .enum(["unknown", "online", "offline", "degraded", "maintenance"])
          .describe("Status consolidado")
          .optional(),
        location: z.string().min(1).describe("UUID ou codigo do local").optional(),
        q: z.string().min(1).describe("Busca textual por nome/hostname").optional(),
        ...paginationSchema,
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ type, status, location, q, page, pageSize }) =>
      run(() =>
        client.get("/api/v1/equipment", { type, status, location, q, page, pageSize }),
      ),
  );

  server.registerTool(
    "noc_get_equipment_status",
    {
      description:
        "Status consolidado atual de um equipamento (painel). Somente-leitura.",
      inputSchema: z.object({
        id: z.string().min(1).describe("UUID do equipamento"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) =>
      run(() => client.get(`/api/v1/equipment/${encodeURIComponent(id)}/status`)),
  );

  server.registerTool(
    "noc_list_recent_events",
    {
      description:
        "Eventos recentes de monitoramento (filtros: source, severity, equipment, periodo). Somente-leitura.",
      inputSchema: z.object({
        source: z
          .string()
          .min(1)
          .describe("Fonte: zabbix, prometheus, blackbox, sigav, manual, api")
          .optional(),
        severity: severitySchema.optional(),
        equipmentId: z.string().min(1).describe("UUID do equipamento").optional(),
        from: z.string().min(1).describe("Inicio ISO-8601 UTC, ex.: 2026-01-01T00:00:00Z").optional(),
        to: z.string().min(1).describe("Fim ISO-8601 UTC").optional(),
        ...paginationSchema,
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ source, severity, equipmentId, from, to, page, pageSize }) =>
      run(() =>
        client.get("/api/v1/events", {
          source,
          severity,
          equipment: equipmentId,
          from,
          to,
          page,
          pageSize,
        }),
      ),
  );

  server.registerTool(
    "noc_get_tv_panel",
    {
      description:
        "Snapshot do painel de TV do NOC (KPIs, links, incidentes recentes). Somente-leitura.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => run(() => client.get("/api/v1/panels/tv")),
  );

  server.registerTool(
    "noc_get_overview_metrics",
    {
      description:
        "KPIs agregados de visao geral da infraestrutura. Somente-leitura.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => run(() => client.get("/api/v1/metrics/overview")),
  );
}
