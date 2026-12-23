import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { JwtVerifierService } from "../security/jwt-verifier.service";
import { RedisService } from "../../infra/redis/redis.service";
import type { AuthUser } from "../auth-user";

/**
 * Verifica JWT RS256 (Bearer) e anexa request.user (SPEC-08/09).
 * Revogacao: jti em denylist no Redis (logout/rotacao) bloqueia ate o exp.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtVerifier: JwtVerifierService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) {
      throw new UnauthorizedException("Autenticacao obrigatoria.");
    }
    let payload;
    try {
      payload = this.jwtVerifier.verify(token, "access");
    } catch {
      throw new UnauthorizedException("Token invalido ou expirado.");
    }
    if (payload.jti && (await this.redis.denyHas(payload.jti))) {
      throw new UnauthorizedException("Token revogado.");
    }
    if (!payload.sub || !payload.role) {
      throw new UnauthorizedException("Token sem identidade valida.");
    }
    request.user = { id: payload.sub, username: payload.username, role: payload.role };
    return true;
  }
}
