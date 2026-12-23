import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Paginated } from "@noc/contracts";
import type { AuthUser } from "../../common/auth-user";
import { PrismaService } from "../../infra/database/prisma.service";
import { PaginationDto } from "../../common/dto/pagination.dto";

const ACTIVE: Prisma.EnumIncidentStatusFilter["in"] = ["open", "acknowledged", "in_progress"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Evita P2023 (uuid invalido) vazando como 500: id malformado = 404. */
function assertUuid(id: string): void {
  if (!UUID_RE.test(id)) {
    throw new NotFoundException(`Incidente ${id} nao encontrado.`);
  }
}

type TransitionAction = "ack" | "resolve" | "close" | "comment";

/**
 * Maquina de estados dos incidentes (SPEC-03 §3.4 + SPEC-08 §8.3):
 * open -> acknowledged -> in_progress -> resolved -> closed.
 * Toda transicao grava incident_history + audit_logs (ator, antes/depois).
 */
@Injectable()
export class IncidentsService {
  constructor(private readonly prisma: PrismaService) {}

  private static readonly ALLOWED: Record<TransitionAction, string[]> = {
    ack: ["open"],
    resolve: ["acknowledged", "in_progress", "open"],
    close: ["resolved"],
    comment: ["open", "acknowledged", "in_progress", "resolved", "closed"],
  };

  private static readonly TARGET: Partial<Record<TransitionAction, string>> = {
    ack: "acknowledged",
    resolve: "resolved",
    close: "closed",
  };

  async list(
    query: { status?: string; severity?: string; equipment?: string; from?: string; to?: string } &
      PaginationDto,
  ): Promise<Paginated<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const where: Prisma.IncidentWhereInput = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.severity ? { severity: query.severity as never } : {}),
      ...(query.equipment ? { equipmentId: query.equipment } : {}),
      ...(query.from || query.to
        ? {
            openedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.incident.count({ where }),
      this.prisma.incident.findMany({
        where,
        orderBy: { openedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          severity: true,
          status: true,
          openedAt: true,
          acknowledgedAt: true,
          resolvedAt: true,
          equipment: { select: { id: true, name: true, type: { select: { name: true } } } },
          metadata: true,
        },
      }),
    ]);
    return { items: rows, page, pageSize, total };
  }

  async getById(id: string): Promise<Record<string, unknown>> {
    assertUuid(id);
    const incident = await this.prisma.incident.findUnique({
      where: { id },
      include: {
        equipment: { select: { id: true, name: true, hostname: true } },
        history: { orderBy: { createdAt: "asc" }, take: 200 },
      },
    });
    if (!incident) {
      throw new NotFoundException(`Incidente ${id} nao encontrado.`);
    }
    return incident;
  }

  async getHistory(id: string, query: PaginationDto): Promise<Paginated<Record<string, unknown>>> {
    assertUuid(id);
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const incident = await this.prisma.incident.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!incident) {
      throw new NotFoundException(`Incidente ${id} nao encontrado.`);
    }
    const where: Prisma.IncidentHistoryWhereInput = { incidentId: id };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.incidentHistory.count({ where }),
      this.prisma.incidentHistory.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows, page, pageSize, total };
  }

  async create(
    dto: { title: string; severity: string; description?: string; equipmentId?: string },
    actor: AuthUser,
  ): Promise<Record<string, unknown>> {
    return this.prisma.$transaction(async (tx) => {
      const incident = await tx.incident.create({
        data: {
          title: dto.title,
          description: dto.description ?? null,
          severity: dto.severity as never,
          status: "open",
          equipmentId: dto.equipmentId ?? null,
        },
      });
      await tx.incidentHistory.create({
        data: {
          incidentId: incident.id,
          action: "created",
          actorId: actor.id,
          actorType: "user",
          newValue: { severity: incident.severity, manual: true },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "incident.create",
          entity: "incident",
          entityId: incident.id,
          newValue: { title: incident.title, severity: incident.severity },
        },
      });
      return incident;
    });
  }

  async transition(
    action: TransitionAction,
    incidentId: string,
    actor: AuthUser,
    comment?: string,
  ): Promise<Record<string, unknown>> {
    if (action === "comment") {
      return this.addComment(incidentId, actor, comment ?? "");
    }
    return this.prisma.$transaction(async (tx) => {
      assertUuid(incidentId);
      const incident = await tx.incident.findUnique({
        where: { id: incidentId },
        select: { id: true, status: true, severity: true, title: true },
      });
      if (!incident) {
        throw new NotFoundException(`Incidente ${incidentId} nao encontrado.`);
      }
      if (!IncidentsService.ALLOWED[action].includes(incident.status)) {
        throw new ConflictException(
          `Transicao invalida: ${action} nao permitido a partir de "${incident.status}".`,
        );
      }
      const targetStatus = IncidentsService.TARGET[action]!;
      const now = new Date();
      const data: Prisma.IncidentUpdateInput = { status: targetStatus as never };
      if (action === "ack") {
        data.acknowledgedAt = now;
        data.acknowledgedBy = { connect: { id: actor.id } };
      }
      if (action === "resolve") {
        data.resolvedAt = now;
        data.resolvedBy = { connect: { id: actor.id } };
      }
      if (action === "close") {
        data.closedAt = now;
      }
      const updated = await tx.incident.update({ where: { id: incidentId }, data });
      await tx.incidentHistory.create({
        data: {
          incidentId,
          action,
          actorId: actor.id,
          actorType: "user",
          oldValue: { status: incident.status },
          newValue: { status: targetStatus },
          comment: comment ?? null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: `incident.${action}`,
          entity: "incident",
          entityId: incidentId,
          oldValue: { status: incident.status },
          newValue: { status: targetStatus },
        },
      });
      return updated;
    });
  }

  async addComment(
    incidentId: string,
    actor: AuthUser,
    comment: string,
  ): Promise<Record<string, unknown>> {
    assertUuid(incidentId);
    const incident = await this.prisma.incident.findUnique({
      where: { id: incidentId },
      select: { id: true },
    });
    if (!incident) {
      throw new NotFoundException(`Incidente ${incidentId} nao encontrado.`);
    }
    return this.prisma.incidentHistory.create({
      data: {
        incidentId,
        action: "comment",
        actorId: actor.id,
        actorType: "user",
        comment,
      },
    });
  }

  /** Placeholder mantido para rotinas de notificacao (Fase 7). */
  notifyStatusChange(): never {
    throw new ServiceUnavailableException("Notificacoes — Fase 7.");
  }
}
