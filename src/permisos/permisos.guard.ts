import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { PERMISO_KEY, type PermisoRequerido } from './permiso.decorator.js';
import { puede } from './permisos.js';

/** Guard global: si la ruta tiene @Permiso / @PermisoAlguno, el rol debe cumplir al menos uno. */
@Injectable()
export class PermisosGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requeridos = this.reflector.getAllAndOverride<PermisoRequerido[] | undefined>(PERMISO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requeridos?.length) return true;

    const user = context.switchToHttp().getRequest<{ user?: JwtPayload }>().user;
    if (user && requeridos.some(([modulo, accion]) => puede(user.role, modulo, accion))) return true;

    throw new ForbiddenException('No tiene permiso para esta acción');
  }
}
