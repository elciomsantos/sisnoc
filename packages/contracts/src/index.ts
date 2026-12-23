/**
 * Contratos compartilhados do NOC (SPEC-02/SPEC-03 de modelos/modelos.md).
 * Fonte unica de enums/tipos entre apps/api, apps/web e apps/mcp-server.
 */

export const SEVERITIES = ["P1", "P2", "P3", "P4"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = [
  "open",
  "acknowledged",
  "in_progress",
  "resolved",
  "closed",
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const EQUIPMENT_STATUSES = [
  "unknown",
  "online",
  "offline",
  "degraded",
  "maintenance",
] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const EVENT_ORIGINS = [
  "zabbix",
  "prometheus",
  "blackbox",
  "sigav",
  "manual",
  "api",
] as const;
export type EventOrigin = (typeof EVENT_ORIGINS)[number];

export const ROLES = ["admin", "operator", "viewer", "tv"] as const;
export type RoleName = (typeof ROLES)[number];

/** Padrao de erro da API (SPEC-03 §3.9). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
}

/** Resposta de GET /api/v1/panels/tv (SPEC-03 §3.6). */
export interface PanelTvSnapshot {
  generatedAt: string;
  overallStatus: "online" | "degraded" | "critical" | "unknown";
  counts: {
    equipmentOnline: number;
    equipmentOffline: number;
    p1Active: number;
    p2Active: number;
  };
  links: Array<{
    name: string;
    status: string;
    latencyMs: number | null;
    lossPct: number | null;
  }>;
  recentIncidents: Array<{
    id: string;
    severity: Severity;
    title: string;
    openedAt: string;
  }>;
}
