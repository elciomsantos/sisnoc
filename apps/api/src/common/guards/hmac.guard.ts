import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";

/**
 * STUB do scaffold para o webhook SIGAV.
 * TODO(Fase 7, SPEC-04 §4.2/decisao D6): validar HMAC-SHA256 do corpo cru +
 * timestamp dentro de 5 min (anti-replay), segredo SIGAV_WEBHOOK_SECRET,
 * comparacao em tempo constante. Rejeitar assinatura invalida com 401.
 */
@Injectable()
export class HmacGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.headers["x-sigav-signature"]) {
      throw new UnauthorizedException("Assinatura do webhook ausente.");
    }
    return true;
  }
}
