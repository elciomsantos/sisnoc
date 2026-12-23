import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PrismaService } from "../infra/database/prisma.service";
import { RedisService } from "../infra/redis/redis.service";

type CheckStatus = "ok" | "down" | "not_configured";

/**
 * Liveness x readiness (decisao D7 do plano):
 * ready so falha (503) se dependencia obrigatoria (PostgreSQL) estiver fora;
 * Redis/Zabbix/SIGAV aparecem como `degraded` no corpo.
 */
@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  @Get("live")
  @ApiOperation({ summary: "Liveness: processo no ar" })
  live(): { status: string; timestamp: string } {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness: dependencias obrigatorias" })
  async ready(@Res() response: Response): Promise<void> {
    const databaseUrl = this.config.get<string>("databaseUrl") ?? "";
    let database: CheckStatus;
    if (!databaseUrl) {
      database = "not_configured";
    } else {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        database = "ok";
      } catch {
        database = "down";
      }
    }

    const redisStatus = this.redis.getStatus();
    const checks = {
      database,
      redis: redisStatus.connected
        ? "ok"
        : redisStatus.configured
          ? "degraded"
          : "not_configured",
    };

    const notReady = database === "down";
    const body = {
      status: notReady ? "not_ready" : "ready",
      checks,
      ...(checks.redis === "degraded" || checks.redis === "not_configured"
        ? { degraded: [checks.redis === "degraded" ? "redis" : "redis"] }
        : {}),
      timestamp: new Date().toISOString(),
    };

    response
      .status(notReady ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK)
      .json(body);
  }
}
