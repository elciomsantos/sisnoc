import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../infra/database/prisma.service";

/**
 * Snapshots dos paineis (SPEC-03 §3.6) agregados do banco (Fase 5).
 * TODO(Fase 6): cache Redis no painel operacional e badge de stale.
 */
@Injectable()
export class PanelsService {
  constructor(private readonly prisma: PrismaService) {}

  async infra(): Promise<Record<string, unknown>> {
    const [servers, network, databases] = await this.prisma.$transaction([
      this.prisma.equipment.findMany({
        where: { type: { name: "server" } },
        select: { id: true, name: true, status: true, statusSince: true, hostname: true },
        orderBy: { name: "asc" },
        take: 100,
      }),
      this.prisma.equipment.findMany({
        where: { type: { name: "switch" } },
        select: { id: true, name: true, status: true, statusSince: true },
        orderBy: { name: "asc" },
        take: 100,
      }),
      this.prisma.equipment.findMany({
        where: { type: { name: "db" } },
        select: { id: true, name: true, status: true, statusSince: true },
        orderBy: { name: "asc" },
        take: 50,
      }),
    ]);
    return { generatedAt: new Date().toISOString(), servers, network, databases };
  }

  async security(): Promise<Record<string, unknown>> {
    const activeStatuses = ["open", "acknowledged", "in_progress"] as const;
    const [cameras, dvrs, openIncidents, recentAlarms] = await this.prisma.$transaction([
      this.prisma.equipment.groupBy({
        by: ["status"],
        where: { type: { name: "camera" } },
        orderBy: { status: "asc" },
        _count: { _all: true },
      }),
      this.prisma.equipment.groupBy({
        by: ["status"],
        where: { type: { name: "dvr" } },
        orderBy: { status: "asc" },
        _count: { _all: true },
      }),
      this.prisma.incident.findMany({
        where: { status: { in: [...activeStatuses] } },
        select: {
          id: true,
          title: true,
          severity: true,
          status: true,
          openedAt: true,
          equipment: { select: { name: true } },
        },
        orderBy: { openedAt: "desc" },
        take: 50,
      }),
      this.prisma.alarm.findMany({
        orderBy: { triggeredAt: "desc" },
        take: 20,
        select: {
          id: true,
          severity: true,
          message: true,
          triggeredAt: true,
          clearedAt: true,
          equipment: { select: { name: true } },
        },
      }),
    ]);
    return {
      generatedAt: new Date().toISOString(),
      cameras: { byStatus: cameras, dvrsByStatus: dvrs },
      incidents: openIncidents,
      alarms: recentAlarms,
    };
  }
}
