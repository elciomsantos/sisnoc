import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";

/**
 * STUB do scaffold — NAO usar como controle de seguranca em producao.
 * TODO(Fase 5, SPEC-08/09): verificar JWT RS256 (chave publica /run/secrets),
 * anexar `request.user` com papel, e rejeitar sem token valido.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    return true;
  }
}
