import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { Role } from '../enums/role.enum.js';
import type { JwtPayload } from '../jwt-payload.interface.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard (RF-36)', () => {
  const reflector = { getAllAndOverride: vi.fn(() => false) } as unknown as Reflector;
  const jwt = { verifyAsync: vi.fn() };
  const users = { findOne: vi.fn() };
  const guard = new JwtAuthGuard(jwt as unknown as JwtService, reflector, users as unknown as Repository<User>);

  const contexto = () => {
    const request: { headers: { authorization: string }; user?: JwtPayload } = {
      headers: { authorization: 'Bearer token' },
    };
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { request, context };
  };

  const enBase = (overrides: Partial<User> = {}) => ({
    id: 'u1',
    username: 'bill',
    role: Role.ADMIN,
    activo: true,
    versionSesion: 1,
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', username: 'bill', role: Role.INSPECTOR, ver: 1 });
  });

  it('usa el rol y el nombre actuales de la base, no los del token', async () => {
    users.findOne.mockResolvedValue(enBase({ username: 'bill2' }));
    const { request, context } = contexto();
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ sub: 'u1', username: 'bill2', role: Role.ADMIN, ver: 1 });
  });

  it('rechaza a un usuario desactivado aunque el token sea válido', async () => {
    users.findOne.mockResolvedValue(enBase({ activo: false }));
    await expect(guard.canActivate(contexto().context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza un token emitido antes de cambiar la contraseña', async () => {
    users.findOne.mockResolvedValue(enBase({ versionSesion: 2 }));
    await expect(guard.canActivate(contexto().context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza si el usuario ya no existe', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(guard.canActivate(contexto().context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('acepta tokens antiguos sin versión mientras el usuario no haya cambiado la contraseña', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', username: 'bill', role: Role.ADMIN });
    users.findOne.mockResolvedValue(enBase({ versionSesion: 0 }));
    await expect(guard.canActivate(contexto().context)).resolves.toBe(true);
  });
});
