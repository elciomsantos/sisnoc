import { Injectable } from "@nestjs/common";
import type { PanelTvSnapshot } from "@noc/contracts";

/**
 * STUB do scaffold — snapshots zerados no formato da SPEC-03 §3.6.
 * TODO(Fase 6): agregar de monitoring_status/incidents reais (cache Redis 15s
 * na TV), indicar generatedAt para o badge de dados desatualizados.
 */
@Injectable()
export class PanelsService {
  tv(): PanelTvSnapshot {
    return {
      generatedAt: new Date().toISOString(),
      overallStatus: "unknown",
      counts: {
        equipmentOnline: 0,
        equipmentOffline: 0,
        p1Active: 0,
        p2Active: 0,
      },
      links: [],
      recentIncidents: [],
    };
  }

  infra(): Record<string, unknown> {
    return { generatedAt: new Date().toISOString(), servers: [], network: [], databases: [] };
  }

  security(): Record<string, unknown> {
    return { generatedAt: new Date().toISOString(), cameras: [], alarms: [], incidents: [] };
  }
}
