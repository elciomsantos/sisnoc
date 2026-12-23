import { Injectable } from "@nestjs/common";

/**
 * STUB do scaffold — snapshots zerados no formato da SPEC-03 §3.6.
 * TODO(Fase 6): agregar de monitoring_status/incidents reais (cache Redis),
 * indicar generatedAt para o badge de dados desatualizados.
 */
@Injectable()
export class PanelsService {
  infra(): Record<string, unknown> {
    return { generatedAt: new Date().toISOString(), servers: [], network: [], databases: [] };
  }

  security(): Record<string, unknown> {
    return { generatedAt: new Date().toISOString(), cameras: [], alarms: [], incidents: [] };
  }
}
