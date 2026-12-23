import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Paginated } from "@noc/contracts";
import { PrismaService } from "../../infra/database/prisma.service";
import { PaginationDto } from "../../common/dto/pagination.dto";
import type { EquipmentListQueryDto } from "./dto/equipment-query.dto";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Consultas reais (Fase 5): lista com filtros, detalhe, status consolidado
 * e historico de eventos. Criacao/atualizacao fica para o importador de
 * rastreamento/sincronizacao (Fase 2/5) — mutacoes manuais continuam 503.
 */

/** Evita P2023 (uuid invalido) vazando como 500: id malformado = 404. */
function assertUuid(id: string): void {
  if (!UUID_RE.test(id)) {
    throw new NotFoundException(`Equipamento ${id} nao encontrado.`);
  }
}
@Injectable()
export class EquipmentService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: EquipmentListQueryDto): Promise<Paginated<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const where: Prisma.EquipmentWhereInput = {
      ...(query.type ? { type: { name: query.type } } : {}),
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.location ? { locationId: query.location } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { hostname: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.equipment.count({ where }),
      this.prisma.equipment.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          hostname: true,
          status: true,
          statusSince: true,
          type: { select: { name: true, category: true } },
          location: { select: { id: true, name: true } },
        },
      }),
    ]);
    return { items: rows, page, pageSize, total };
  }

  async getById(id: string): Promise<Record<string, unknown>> {
    assertUuid(id);
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        hostname: true,
        status: true,
        statusSince: true,
        metadata: true,
        type: { select: { name: true, category: true } },
        location: { select: { id: true, name: true, code: true } },
        interfaces: {
          select: { name: true, adminStatus: true, operStatus: true, ifIndex: true },
        },
      },
    });
    if (!equipment) {
      throw new NotFoundException(`Equipamento ${id} nao encontrado.`);
    }
    return equipment;
  }

  async getStatus(id: string): Promise<Record<string, unknown>> {
    assertUuid(id);
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
      select: { id: true, name: true, status: true, statusSince: true },
    });
    if (!equipment) {
      throw new NotFoundException(`Equipamento ${id} nao encontrado.`);
    }
    const metrics = await this.prisma.monitoringStatus.findMany({
      where: { equipmentId: id },
      select: {
        metric: true,
        valueNum: true,
        valueText: true,
        unit: true,
        severity: true,
        updatedAt: true,
        source: { select: { name: true } },
      },
    });
    return { ...equipment, metrics };
  }

  async listEvents(
    equipmentId: string,
    query: PaginationDto,
  ): Promise<Paginated<Record<string, unknown>>> {
    assertUuid(equipmentId);
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const equipment = await this.prisma.equipment.findUnique({
      where: { id: equipmentId },
      select: { id: true },
    });
    if (!equipment) {
      throw new NotFoundException(`Equipamento ${equipmentId} nao encontrado.`);
    }
    const where: Prisma.MonitoringEventWhereInput = { equipmentId };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.monitoringEvent.count({ where }),
      this.prisma.monitoringEvent.findMany({
        where,
        orderBy: { eventTime: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          externalId: true,
          eventTime: true,
          severity: true,
          category: true,
          title: true,
        },
      }),
    ]);
    return { items: rows, page, pageSize, total };
  }

  create(): never {
    throw new ServiceUnavailableException(
      "Criacao de equipamento via importador/sincronizacao (Fase 2/5).",
    );
  }

  update(): never {
    throw new ServiceUnavailableException(
      "Atualizacao de equipamento via importador/sincronizacao (Fase 2/5).",
    );
  }

  remove(): never {
    throw new ServiceUnavailableException("Remocao (soft) de equipamento — Fase 5.");
  }
}
