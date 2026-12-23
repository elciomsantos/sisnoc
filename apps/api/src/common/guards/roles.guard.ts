import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { RoleName } from "@noc/contracts";

export const ROLES_KEY = "roles";
export const Roles = (...roles: RoleName[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

/**
 * STUB do scaffold — NAO usar como controle de seguranca em producao.
 * TODO(Fase 5, SPEC-09): comparar `request.user.role` (do JwtAuthGuard real)
 * com os papeis exigidos via @Roles(...); backend e a fonte de verdade do RBAC.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<RoleName[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    void required;
    return true;
  }
}
