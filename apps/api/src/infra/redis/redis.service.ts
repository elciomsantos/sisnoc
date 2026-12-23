import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

/**
 * Redis real (Fase 5): denylist de tokens (logout/rotacao) e base para
 * BullMQ (Fase 7) e cache SIGAV. Ping real para o /health/ready (D6).
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client?: Redis;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const url = this.config.get<string>("redisUrl");
    if (!url) {
      this.logger.warn("REDIS_URL nao configurado — sem cache/denylist (ok em dev).");
      return;
    }
    this.client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    this.client.on("error", () => undefined); // status via ping(); sem spam no log
    try {
      await this.client.connect();
      this.logger.log("Redis conectado.");
    } catch (error) {
      this.logger.warn(
        `Redis nao conectou: ${error instanceof Error ? error.message : "erro desconhecido"}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit().catch(() => undefined);
  }

  isConfigured(): boolean {
    return Boolean(this.config.get<string>("redisUrl"));
  }

  isConnected(): boolean {
    return this.client?.status === "ready";
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      return (await this.client.ping()) === "PONG";
    } catch {
      return false;
    }
  }

  /** Marca um jti como revogado ate o expirar natural do token. */
  async denyJti(jti: string, ttlSeconds: number): Promise<void> {
    if (!this.client || !this.isConnected()) return;
    try {
      await this.client.set(`noc:deny:${jti}`, "1", "EX", Math.max(1, ttlSeconds));
    } catch {
      // Sem Redis o token morre sozinho no TTL; log leve.
      this.logger.warn("denyJti falhou (Redis indisponivel).");
    }
  }

  async denyHas(jti: string): Promise<boolean> {
    if (!this.client || !this.isConnected()) return false;
    try {
      return (await this.client.get(`noc:deny:${jti}`)) === "1";
    } catch {
      return false;
    }
  }
}
