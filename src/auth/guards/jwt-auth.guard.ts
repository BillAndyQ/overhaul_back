import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { User } from '../entities/user.entity.js';
import { JwtPayload } from '../jwt-payload.interface.js';

/**
 * Guard global: toda ruta exige un token válido salvo las marcadas con @Public().
 *
 * RF-36: además de la firma, revisa en la base que el usuario siga activo y que el token
 * no sea anterior a un cambio de contraseña. El rol y el nombre se toman de la base, así
 * un cambio de rol aplica de inmediato sin esperar a que el token venza.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token no proporcionado');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    const user = await this.users.findOne({
      where: { id: payload.sub },
      select: { id: true, username: true, role: true, activo: true, versionSesion: true },
    });
    if (!user || !user.activo || (payload.ver ?? 0) !== user.versionSesion) {
      throw new UnauthorizedException('Su sesión ya no es válida. Inicie sesión nuevamente.');
    }

    request.user = { sub: user.id, username: user.username, role: user.role, ver: user.versionSesion };
    return true;
  }
}
