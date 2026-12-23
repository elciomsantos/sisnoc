import { Injectable } from "@nestjs/common";
import type { Paginated } from "@noc/contracts";
import { PrismaService } from "../../infra/database/prisma.service";
import { PaginationDto } from "../../common/dto/pagination.dto";

/** Consulta de auditoria (admin, SPEC-09): mutacoes com ator e antes/depois. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationDto): Promise<Paginated<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count(),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { actor: { select: { username: true } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({ ...row, id: row.id.toString() })),
      page,
      pageSize,
      total,
    };
  }
}
