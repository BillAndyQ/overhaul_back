import {
  applyDecorators,
  CallHandler,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { camposNoEditables, filtrarLecturaProfunda } from './campos.js';
import type { Modulo } from './permisos.config.js';

export const CAMPOS_KEY = 'camposProtegidos';

type RequestConUsuario = { user?: JwtPayload; body?: unknown; method: string };

function leerContexto(reflector: Reflector, context: ExecutionContext) {
  const modulo = reflector.getAllAndOverride<Modulo | undefined>(CAMPOS_KEY, [
    context.getHandler(),
    context.getClass(),
  ]);
  const request = context.switchToHttp().getRequest<RequestConUsuario>();
  return { modulo, request, user: request.user };
}

/** Rechaza (403) las escrituras que incluyan campos que el rol no puede editar. */
@Injectable()
export class CamposEscrituraGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { modulo, request, user } = leerContexto(this.reflector, context);
    if (!modulo || !['POST', 'PUT', 'PATCH'].includes(request.method)) return true;
    if (!user) throw new ForbiddenException('No tiene permiso para esta acción');

    const prohibidos = camposNoEditables(user.role, modulo, request.body);
    if (prohibidos.length) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: `No tiene permiso para modificar: ${prohibidos.join(', ')}`,
        campos: prohibidos,
      });
    }
    return true;
  }
}

/** Quita de la respuesta los campos que el rol no puede ver. */
@Injectable()
export class FiltrarCamposInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { modulo, user } = leerContexto(this.reflector, context);
    if (!modulo) return next.handle();
    // Nunca devolver datos protegidos sin saber quién los pide
    if (!user) throw new ForbiddenException('No tiene permiso para esta acción');

    return next.handle().pipe(map((data: unknown) => filtrarLecturaProfunda(user.role, modulo, data)));
  }
}

/**
 * RF-04: aplica los permisos por campo de permisos.config.ts a un controlador o ruta.
 *  - Respuestas: se eliminan los campos que el rol no puede ver (en cualquier nivel).
 *  - POST/PUT/PATCH: si el body trae un campo que el rol no puede editar, responde 403.
 *
 * Ej.:
 *   @CamposProtegidos('ot_persona')
 *   @Controller('ot-personas')
 *   export class OtPersonasController { ... }
 */
export const CamposProtegidos = (modulo: Modulo) =>
  applyDecorators(
    SetMetadata(CAMPOS_KEY, modulo),
    UseGuards(CamposEscrituraGuard),
    UseInterceptors(FiltrarCamposInterceptor),
  );
