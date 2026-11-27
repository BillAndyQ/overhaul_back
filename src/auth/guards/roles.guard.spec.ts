import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums/role.enum.js';
import { RolesGuard } from './roles.guard.js';

const contextFor = (role?: Role) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: vi.fn() } as unknown as Reflector & {
    getAllAndOverride: ReturnType<typeof vi.fn>;
  };
  const guard = new RolesGuard(reflector);

  it('deja pasar si la ruta no exige roles', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(contextFor(Role.INSPECTOR))).toBe(true);
  });

  it('deja pasar a un rol permitido', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.CONTADOR]);
    expect(guard.canActivate(contextFor(Role.CONTADOR))).toBe(true);
  });

  it('el superadmin siempre pasa', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.CONTADOR]);
    expect(guard.canActivate(contextFor(Role.SUPERADMIN))).toBe(true);
  });

  it('rechaza a un rol no permitido', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.CONTADOR]);
    expect(() => guard.canActivate(contextFor(Role.INSPECTOR))).toThrow(ForbiddenException);
  });
});
