import type { EquipmentStatus, Severity } from "@noc/contracts";
import { Badge } from "./ui/badge";

const SEVERITY_CLASS: Record<Severity, string> = {
  P1: "border-red-500 text-red-400",
  P2: "border-orange-500 text-orange-400",
  P3: "border-yellow-500 text-yellow-400",
  P4: "border-blue-500 text-blue-400",
};

/** Badge de severidade P1-P4 (SPEC-02) para incidentes/eventos. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${SEVERITY_CLASS[severity]}`}
    >
      {severity}
    </span>
  );
}

const EQUIPMENT_LABEL: Record<EquipmentStatus, string> = {
  online: "Online",
  offline: "Offline",
  degraded: "Degradado",
  maintenance: "Manutencao",
  unknown: "Desconhecido",
};

/** Badge de status consolidado de equipamento (SPEC-02). */
export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  return <Badge>{EQUIPMENT_LABEL[status]}</Badge>;
}
