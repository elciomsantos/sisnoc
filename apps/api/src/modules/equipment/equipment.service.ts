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
 * TODO(Fase 5): CRUD via Prisma (soft delete), filtros type/location/status/q,
 * status consolidado de monitoring_status e historico de eventos.
 * Inventario inicial vem da Fase 0 + sincronizacao SIGAV/Zabbix (Fases 7-8).
 */
@Injectable()
export class EquipmentService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  getById(id: string): never {
    throw new NotFoundException(`Equipamento ${id} nao encontrado.`);
  }

  getStatus(id: string): never {
    throw new NotFoundException(
      `Status do equipamento ${id} nao encontrado (sem dados — Fase 5).`,
    );
  }

  listEvents(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  create(): never {
    throw new ServiceUnavailableException("Criacao de equipamento — Fase 5.");
  }

  update(): never {
    throw new ServiceUnavailableException("Atualizacao de equipamento — Fase 5.");
  }

  remove(): never {
    throw new ServiceUnavailableException("Remocao (soft) de equipamento — Fase 5.");
  }
}
