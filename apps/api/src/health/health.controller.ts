import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PrismaService } from "../infra/database/prisma.service";
import { RedisService } from "../infra/redis/redis.service";

type CheckStatus = "ok" | "down" | "not_configured";

/**
 * Liveness x readiness (decisao D6 do plano):
 * ready falha (503) se dependencia obrigatoria configurada estiver fora
 * (PostgreSQL sempre; Redis quando REDIS_URL definido — producao).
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

    const redisConfigured = this.redis.isConfigured();
    const redisPing = redisConfigured ? await this.redis.ping() : false;
    const redis: CheckStatus = !redisConfigured
      ? "not_configured"
      : redisPing
        ? "ok"
        : "down";

    const notReady = database === "down" || redis === "down";
    const body = {
      status: notReady ? "not_ready" : "ready",
      checks: { database, redis },
      timestamp: new Date().toISOString(),
    };

    response
      .status(notReady ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK)
      .json(body);
  }
}
