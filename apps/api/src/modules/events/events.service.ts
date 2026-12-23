import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import type { Paginated } from "@noc/contracts";
import { PrismaService } from "../../infra/database/prisma.service";
import { PaginationDto } from "../../common/dto/pagination.dto";
import type { IngestEventDto } from "./dto/event.dto";

const DEDUP_WINDOW_MINUTES = 5;

/**
 * Ingestao idempotente e deduplicacao (SPEC-03 §3.5 + SPEC-08 §8.3).
 * - UNIQUE(source_id, external_id) garante idempotencia;
 * - dedup_key agrupa eventos repetidos em UM incidente dentro da janela;
 * - equipmentExternalRef nao resolvido gera incidente sem vinculo
 *   sinalizado (payload.unresolved), nunca perde o evento.
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private dedupKey(input: {
    equipmentId?: string | null;
    category?: string | null;
    title: string;
  }): string {
    return createHash("sha256")
      .update(
        `${input.equipmentId ?? "none"}|${input.category ?? "availability"}|${input.title
          .trim()
          .toLowerCase()}`,
      )
      .digest("hex");
  }

  async ingest(dto: IngestEventDto): Promise<{
    received: boolean;
    duplicated?: boolean;
    eventId?: string;
    incidentId?: string;
  }> {
    const source = await this.prisma.monitoringSource.findUnique({
      where: { name: dto.source },
    });
    if (!source) {
      // Fonte sempre existe via seed; defensivo para fontes novas.
      throw new Error(`Fonte de monitoramento desconhecida: ${dto.source}`);
    }

    const equipment = dto.equipmentExternalRef
      ? await this.prisma.equipment.findFirst({
          where: { externalRef: dto.equipmentExternalRef },
          select: { id: true },
        })
      : null;

    const eventTime = new Date(dto.eventTime);
    const dedupKey = this.dedupKey({
      equipmentId: equipment?.id,
      category: dto.category,
      title: dto.title,
    });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const event = await tx.monitoringEvent.create({
          data: {
            sourceId: source.id,
            equipmentId: equipment?.id ?? null,
            externalId: dto.externalId,
            eventTime,
            severity: dto.severity,
            category: dto.category ?? "availability",
            title: dto.title,
            description: dto.description ?? null,
            payload: {
              ...(dto.payload ?? {}),
              ...(equipment ? {} : { unresolved: Boolean(dto.equipmentExternalRef) }),
              equipmentExternalRef: dto.equipmentExternalRef ?? null,
            },
            dedupKey,
          },
          select: { id: true },
        });

        const windowStart = new Date(Date.now() - DEDUP_WINDOW_MINUTES * 60_000);
        const openStatuses: Prisma.EnumIncidentStatusFilter["in"] = [
          "open",
          "acknowledged",
          "in_progress",
        ];
        const existingIncident = await tx.incident.findFirst({
          where: {
            dedupKey,
            status: { in: openStatuses },
            openedAt: { gte: windowStart },
          },
          orderBy: { openedAt: "desc" },
        });

        let incidentId = existingIncident?.id;
        if (existingIncident) {
          // Agrupamento: incrementa contador e registra a ocorrencia.
          const meta = (existingIncident.metadata ?? {}) as Record<string, unknown>;
          const occurrences = typeof meta.occurrences === "number" ? meta.occurrences : 1;
          await tx.incident.update({
            where: { id: existingIncident.id },
            data: {
              metadata: {
                ...meta,
                occurrences: occurrences + 1,
                lastEventId: event.id,
              },
            },
          });
        } else {
          const created = await tx.incident.create({
            data: {
              title: dto.title,
              description: dto.description ?? null,
              severity: dto.severity,
              status: "open",
              equipmentId: equipment?.id ?? null,
              dedupKey,
              metadata: equipment
                ? { occurrences: 1, lastEventId: event.id }
                : {
                    occurrences: 1,
                    lastEventId: event.id,
                    unresolved: Boolean(dto.equipmentExternalRef),
                  },
            },
            select: { id: true },
          });
          incidentId = created.id;
          await tx.incidentHistory.create({
            data: {
              incidentId: created.id,
              action: "created",
              actorType: "integration",
              newValue: { severity: dto.severity, source: dto.source },
              comment: `Aberto pelo evento ${dto.externalId} (${dto.source}).`,
            },
          });
        }

        await tx.alarm.create({
          data: {
            eventId: event.id,
            incidentId,
            equipmentId: equipment?.id ?? null,
            sourceId: source.id,
            severity: dto.severity,
            message: dto.title,
          },
        });

        return { received: true, eventId: event.id, incidentId };
      });
    } catch (error) {
      // Idempotencia: reenvio do mesmo (source, externalId) NAO cria nada.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await this.prisma.monitoringEvent.findUnique({
          where: {
            sourceId_externalId: { sourceId: source.id, externalId: dto.externalId },
          },
          select: { id: true },
        });
        this.logger.log(`Evento duplicado ignorado: ${dto.source}/${dto.externalId}`);
        return { received: true, duplicated: true, eventId: existing?.id };
      }
      throw error;
    }
  }

  async list(
    query: {
      source?: string;
      severity?: string;
      equipment?: string;
      from?: string;
      to?: string;
    } & PaginationDto,
  ): Promise<Paginated<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const where: Prisma.MonitoringEventWhereInput = {
      ...(query.source ? { source: { name: query.source } } : {}),
      ...(query.severity ? { severity: query.severity as never } : {}),
      ...(query.equipment ? { equipmentId: query.equipment } : {}),
      ...(query.from || query.to
        ? {
            eventTime: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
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
          receivedAt: true,
          severity: true,
          category: true,
          title: true,
          equipmentId: true,
          processed: true,
        },
      }),
    ]);
    return { items: rows, page, pageSize, total };
  }

  async overview(): Promise<{
    equipmentTotal: number;
    equipmentOnline: number;
    equipmentOffline: number;
    p1Active: number;
    p2Active: number;
  }> {
    const activeStatuses: Prisma.EnumIncidentStatusFilter["in"] = [
      "open",
      "acknowledged",
      "in_progress",
    ];
    const [equipmentTotal, equipmentOnline, equipmentOffline, p1, p2] =
      await this.prisma.$transaction([
        this.prisma.equipment.count(),
        this.prisma.equipment.count({ where: { status: "online" } }),
        this.prisma.equipment.count({ where: { status: "offline" } }),
        this.prisma.incident.count({ where: { severity: "P1", status: { in: activeStatuses } } }),
        this.prisma.incident.count({ where: { severity: "P2", status: { in: activeStatuses } } }),
      ]);
    return { equipmentTotal, equipmentOnline, equipmentOffline, p1Active: p1, p2Active: p2 };
  }
}
