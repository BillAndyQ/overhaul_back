import { ConflictException, ForbiddenException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { Role } from '../auth/enums/role.enum.js';
import { UsuariosService } from './usuarios.service.js';

describe('UsuariosService (RF-36)', () => {
  const repo = {
    existsBy: vi.fn(),
    findOneBy: vi.fn(),
    update: vi.fn(),
    create: vi.fn((u: Partial<User>) => u),
    save: vi.fn(async (u: Partial<User>) => ({ id: 'u1', activo: true, createdAt: new Date(), updatedAt: new Date(), ...u })),
  };
  const service = new UsuariosService(repo as unknown as Repository<User>);

  beforeEach(() => vi.clearAllMocks());

  it('crea un usuario con la contraseña hasheada y no la devuelve', async () => {
    repo.existsBy.mockResolvedValue(false);
    const result = await service.crear({ username: 'bill', password: 'secret123', role: Role.INSPECTOR });

    const guardado = repo.save.mock.calls[0][0] as User;
    expect(await bcrypt.compare('secret123', guardado.password)).toBe(true);
    expect(result).toMatchObject({ id: 'u1', username: 'bill', role: Role.INSPECTOR, activo: true });
    expect(result).not.toHaveProperty('password');
  });

  it('rechaza un nombre de usuario en uso', async () => {
    repo.existsBy.mockResolvedValue(true);
    await expect(service.crear({ username: 'Bill', password: 'secret123', role: Role.ADMIN })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('no modifica la cuenta superadmin', async () => {
    repo.findOneBy.mockResolvedValue({ id: 's1', username: 'root', role: Role.SUPERADMIN, versionSesion: 0 });
    await expect(service.actualizar('s1', { activo: false })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.restablecerPassword('s1', 'nuevaClave1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('al restablecer la contraseña sube la versión de sesión (cierra sus sesiones)', async () => {
    repo.findOneBy.mockResolvedValue({ id: 'u1', username: 'bill', role: Role.CONTADOR, versionSesion: 4 });
    await service.restablecerPassword('u1', 'nuevaClave1');

    const [id, cambios] = repo.update.mock.calls[0] as [string, { password: string; versionSesion: number }];
    expect(id).toBe('u1');
    expect(cambios.versionSesion).toBe(5);
    expect(await bcrypt.compare('nuevaClave1', cambios.password)).toBe(true);
  });
});
