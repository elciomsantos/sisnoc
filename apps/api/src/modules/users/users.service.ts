import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";

/** STUB do scaffold. TODO(Fase 5): CRUD real via Prisma + argon2id + RBAC. */
@Injectable()
export class UsersService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  getById(id: string): never {
    throw new NotFoundException(`Usuario ${id} nao encontrado.`);
  }

  create(): never {
    throw new ServiceUnavailableException("Criacao de usuario — Fase 5.");
  }

  update(): never {
    throw new ServiceUnavailableException("Atualizacao de usuario — Fase 5.");
  }

  remove(): never {
    throw new ServiceUnavailableException("Remocao (soft) de usuario — Fase 5.");
  }

  listRoles(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }

  createRole(): never {
    throw new ServiceUnavailableException("Criacao de papel — Fase 5.");
  }

  updateRole(): never {
    throw new ServiceUnavailableException("Atualizacao de papel — Fase 5.");
  }

  removeRole(): never {
    throw new ServiceUnavailableException("Remocao de papel — Fase 5.");
  }
}
