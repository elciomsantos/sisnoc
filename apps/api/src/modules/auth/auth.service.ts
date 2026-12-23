import { Injectable, ServiceUnavailableException } from "@nestjs/common";

/**
 * STUB do scaffold.
 * TODO(Fase 5, SPEC-08/09): argon2id + JWT RS256 (access 15 min cookie
 * httpOnly, refresh 7d com rotacao/revogacao), lockout 5 falhas/15 min (Redis),
 * MFA TOTP opcional p/ admin. Nunca aceitar credencial fora do banco.
 */
@Injectable()
export class AuthService {
  private notImplemented(action: string): never {
    throw new ServiceUnavailableException(
      `Autenticacao (${action}) nao implementada no scaffold — Fase 5.`,
    );
  }

  login(): never {
    return this.notImplemented("login");
  }

  refresh(): never {
    return this.notImplemented("refresh");
  }

  logout(): never {
    return this.notImplemented("logout");
  }

  me(): never {
    return this.notImplemented("me");
  }
}
