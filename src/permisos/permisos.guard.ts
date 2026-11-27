import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { PERMISO_KEY } from './permiso.decorator.js';
import type { Accion, Modulo } from './permisos.config.js';
import { puede } from './permisos.js';

/** Guard global: si la ruta tiene @Permiso(modulo, accion), el rol debe tenerlo. */
@Injectable()
export class PermisosGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requerido = this.reflector.getAllAndOverride<{ modulo: Modulo; accion: Accion } | undefined>(
      PERMISO_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requerido) return true;

    const user = context.switchToHttp().getRequest<{ user?: JwtPayload }>().user;
    if (user && puede(user.role, requerido.modulo, requerido.accion)) return true;

    throw new ForbiddenException('No tiene permiso para esta acción');
  }
}
