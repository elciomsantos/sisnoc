import {
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { verify } from "@node-rs/argon2";
import type { Response } from "express";
import { PrismaService } from "../../infra/database/prisma.service";
import { RedisService } from "../../infra/redis/redis.service";
import { JwtVerifierService } from "../../common/security/jwt-verifier.service";

const COOKIE_ACCESS = "noc_access";
const COOKIE_REFRESH = "noc_refresh";
const ARGON2_PARAMS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; username: string; role: string; fullName: string | null };
}

/**
 * Autenticacao real da Fase 5 (SPEC-03/08/09): argon2id, JWT RS256,
 * access 15 min + refresh 7 dias com rotacao, revogacao via Redis
 * (denylist de jti) e cookies httpOnly para o frontend.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwt: JwtVerifierService,
  ) {}

  private async pair(
    user: {
      id: string;
      username: string;
      fullName: string | null;
      role: { name: string };
    },
    response: Response,
    isProduction: boolean,
  ): Promise<TokenPair> {
    if (user.role.name !== "admin" && user.role.name !== "operator" && user.role.name !== "viewer") {
      throw new UnauthorizedException("Papel do usuario invalido.");
    }
    const role = user.role.name as "admin" | "operator" | "viewer";
    const accessTtl = this.jwt.accessTtlSeconds();
    const refreshTtl = this.jwt.refreshTtlSeconds();
    const base = { sub: user.id, username: user.username, role };
    const accessToken = this.jwt.sign(base, "access", accessTtl);
    const refreshToken = this.jwt.sign(base, "refresh", refreshTtl);
    const cookieOptions = {
      httpOnly: true,
      sameSite: "strict" as const,
      secure: isProduction,
      path: "/",
    };
    response.cookie(COOKIE_ACCESS, accessToken, { ...cookieOptions, maxAge: accessTtl * 1000 });
    response.cookie(COOKIE_REFRESH, refreshToken, { ...cookieOptions, maxAge: refreshTtl * 1000 });
    return {
      accessToken,
      refreshToken,
      expiresIn: accessTtl,
      user: { id: user.id, username: user.username, role, fullName: user.fullName },
    };
  }

  async login(
    username: string,
    password: string,
    response: Response,
    isProduction: boolean,
  ): Promise<TokenPair> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { role: true },
    });
    const genericError = new UnauthorizedException("Credenciais invalidas.");
    if (!user || !user.isActive) {
      // Mensagem unica: nao facilita enumeracao de contas (seguranca.md §15).
      throw genericError;
    }
    let valid = false;
    try {
      valid = await verify(user.passwordHash, password, ARGON2_PARAMS);
    } catch {
      valid = false;
    }
    if (!valid) {
      throw genericError;
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.pair(user, response, isProduction);
  }

  async refresh(
    refreshToken: string,
    response: Response,
    isProduction: boolean,
  ): Promise<TokenPair> {
    let payload;
    try {
      payload = this.jwt.verify(refreshToken, "refresh");
    } catch {
      throw new UnauthorizedException("Refresh invalido ou expirado.");
    }
    if (payload.jti && (await this.redis.denyHas(payload.jti))) {
      throw new UnauthorizedException("Refresh revogado.");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: true },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Usuario inativo.");
    }
    // Rotacao: refresh usado entra na denylist (ate expirar naturalmente).
    if (payload.jti) {
      await this.redis.denyJti(payload.jti, this.jwt.refreshTtlSeconds());
    }
    return this.pair(user, response, isProduction);
  }

  async logout(accessToken: string, refreshToken: string, response: Response): Promise<void> {
    for (const [token, ttl] of [
      [accessToken, this.jwt.accessTtlSeconds()],
      [refreshToken, this.jwt.refreshTtlSeconds()],
    ] as const) {
      if (!token) continue;
      try {
        const payload = this.jwt.verify(token, "access");
        if (payload.jti) await this.redis.denyJti(payload.jti, ttl);
      } catch {
        try {
          const payload = this.jwt.verify(token, "refresh");
          if (payload.jti) await this.redis.denyJti(payload.jti, ttl);
        } catch {
          // Token ja invalido: nada a revogar.
        }
      }
    }
    response.clearCookie(COOKIE_ACCESS, { path: "/" });
    response.clearCookie(COOKIE_REFRESH, { path: "/" });
  }

  async me(userId: string): Promise<{
    id: string;
    username: string;
    role: string;
    fullName: string | null;
    lastLoginAt: Date | null;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Usuario inativo.");
    }
    return {
      id: user.id,
      username: user.username,
      role: user.role.name,
      fullName: user.fullName,
      lastLoginAt: user.lastLoginAt,
    };
  }
}
