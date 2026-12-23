import {
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";

/**
 * STUB do scaffold.
 * TODO(Fase 5, SPEC-08 §8.3): ingestao idempotente UNIQUE(source_id, external_id),
 * dedup por dedup_key (5 min), agrupamento 60s, supressao por manutencao,
 * dependencias pai-offline e tolerancia a flapping (2 ciclos p/ P1).
 */
@Injectable()
export class EventsService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  ingest(): never {
    throw new ServiceUnavailableException(
      "Ingestao de eventos nao implementada no scaffold — Fase 5.",
    );
  }

  overview(): Record<string, number> {
    return {
      equipmentTotal: 0,
      equipmentOnline: 0,
      equipmentOffline: 0,
      p1Active: 0,
      p2Active: 0,
    };
  }
}
