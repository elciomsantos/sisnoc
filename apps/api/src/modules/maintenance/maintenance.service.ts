import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";

/** STUB do scaffold. TODO(Fase 5): CRUD + supressao de alerta na janela. */
@Injectable()
export class MaintenanceService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  getById(id: string): never {
    throw new NotFoundException(`Manutencao ${id} nao encontrada.`);
  }

  create(): never {
    throw new ServiceUnavailableException("Criacao de manutencao — Fase 5.");
  }

  update(): never {
    throw new ServiceUnavailableException("Atualizacao de manutencao — Fase 5.");
  }

  remove(): never {
    throw new ServiceUnavailableException("Remocao de manutencao — Fase 5.");
  }
}
