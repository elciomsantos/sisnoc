import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import type { Request } from "express";
import { Observable, tap } from "rxjs";

/**
 * STUB do scaffold.
 * TODO(Fase 5, SPEC-08): gravar audit_logs (ator, IP, entidade, antes/depois)
 * para toda mutacao, sem segredos/PII, com X-Request-Id.
 * Por ora apenas log estruturado de requisicoes mutantes.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger("AuditInterceptor");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.method !== "GET") {
      this.logger.log(`${request.method} ${request.url} (auditoria Fase 5)`);
    }
    return next.handle().pipe(tap(() => undefined));
  }
}
