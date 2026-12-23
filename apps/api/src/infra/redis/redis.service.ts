import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface RedisStatus {
  configured: boolean;
  connected: boolean;
  detail: string;
}

/**
 * STUB do scaffold.
 * TODO(Fase 5, decisao D2): conectar ioredis com REDIS_URL; uso = BullMQ
 * (retentativas/DLQ), rate-limit/lockout de login e cache SIGAV (5 min).
 * Nunca conectar Redis em producao sem autenticacao/TLS conforme SPEC-09.
 */
@Injectable()
export class RedisService {
  constructor(private readonly config: ConfigService) {}

  getStatus(): RedisStatus {
    const configured = Boolean(this.config.get<string>("redisUrl"));
    return {
      configured,
      connected: false,
      detail: configured
        ? "Configurado; conexao implementada na Fase 5."
        : "REDIS_URL nao configurado; conexao na Fase 5.",
    };
  }
}
