import { Injectable } from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";

/** STUB do scaffold. TODO(Fase 5): consulta audit_logs (admin) via Prisma. */
@Injectable()
export class AuditService {
  list(query: PaginationDto): Paginated<never> {
    return emptyPage<never>(query);
  }
}
