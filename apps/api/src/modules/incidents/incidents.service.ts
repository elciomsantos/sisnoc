import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";

/**
 * STUB do scaffold.
 * TODO(Fase 5): maquina de estados open→acknowledged→in_progress→resolved→closed,
 * toda transicao em incident_history + audit_logs; dedup_key unico.
 */
@Injectable()
export class IncidentsService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  getById(id: string): never {
    throw new NotFoundException(`Incidente ${id} nao encontrado.`);
  }

  getHistory(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  create(): never {
    throw new ServiceUnavailableException("Criacao de incidente — Fase 5.");
  }

  transition(action: string): never {
    throw new ServiceUnavailableException(
      `Transicao de incidente (${action}) — Fase 5.`,
    );
  }
}
