import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { generateKeyPairSync, type KeyPairKeyObjectResult } from "node:crypto";
import { readFileSync } from "node:fs";
import * as jwt from "jsonwebtoken";

export interface AccessPayload extends jwt.JwtPayload {
  sub: string;
  username: string;
  role: "admin" | "operator" | "viewer";
  typ: "access" | "refresh";
}

/**
 * Assinatura/verificacao JWT RS256 (SPEC-08).
 * Producao: chaves obrigatorias em NOC_JWT_*_KEY_PATH (/run/secrets).
 * Desenvolvimento: gera par efemero em memoria (tokens morrem no restart)
 * e avisa — nunca aceito em producao.
 */
@Injectable()
export class JwtVerifierService {
  private pair?: KeyPairKeyObjectResult;

  constructor(private readonly config: ConfigService) {}

  private pem(which: "private" | "public"): string {
    const path =
      which === "private"
        ? this.config.get<string>("jwtPrivateKeyPath")
        : this.config.get<string>("jwtPublicKeyPath");
    if (path) {
      return readFileSync(path, "utf8");
    }
    if (this.config.get<string>("env") === "production") {
      throw new ServiceUnavailableException(
        "Chaves JWT nao configuradas: defina NOC_JWT_PRIVATE_KEY_PATH e NOC_JWT_PUBLIC_KEY_PATH.",
      );
    }
    if (!this.pair) {
      this.pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
      // eslint-disable-next-line no-console
      console.warn(
        "[jwt] SEM chaves configuradas: par efemero de desenvolvimento em uso (tokens morrem no restart).",
      );
    }
    return which === "private"
      ? this.pair.privateKey.export({ type: "pkcs1", format: "pem" }).toString()
      : this.pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  }

  sign(
    payload: Pick<AccessPayload, "sub" | "username" | "role">,
    typ: "access" | "refresh",
    ttlSeconds: number,
  ): string {
    return jwt.sign(
      { ...payload, typ, jti: randomUUID() },
      this.pem("private"),
      { algorithm: "RS256", expiresIn: ttlSeconds },
    );
  }

  verify(token: string, expectedTyp: "access" | "refresh"): AccessPayload {
    const decoded = jwt.verify(token, this.pem("public"), {
      algorithms: ["RS256"],
    });
    if (typeof decoded === "string") {
      throw new jwt.JsonWebTokenError("Payload inesperado");
    }
    const payload = decoded as AccessPayload;
    if (payload.typ !== expectedTyp) {
      throw new jwt.JsonWebTokenError(`Token do tipo ${payload.typ}, esperado ${expectedTyp}`);
    }
    return payload;
  }

  accessTtlSeconds(): number {
    return this.config.get<number>("jwtAccessTtlSeconds") ?? 900;
  }

  refreshTtlSeconds(): number {
    return this.config.get<number>("jwtRefreshTtlSeconds") ?? 604800;
  }
}
