import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/**
 * STUB do scaffold.
 * TODO(Fase 7/8, SPEC-05 §5.6): cliente da Zabbix API (usuario de servico
 * svc-noc-api) e/ou webhook de medias -> POST /events/ingest com
 * externalId = trigger_eventid e equipment.external_ref = "zabbix:<hostid>".
 */
@Injectable()
export class ZabbixService {
  constructor(private readonly config: ConfigService) {}

  ping(): never {
    void this.config.get<string>("zabbixApiUrl");
    throw new ServiceUnavailableException(
      "Cliente Zabbix nao implementado no scaffold — Fases 7/8.",
    );
  }
}
