import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { LimiteLoginService } from './limite-login.service.js';
import { User } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';

describe('AuthService', () => {
  let service: AuthService;
  const repo = {
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    update: vi.fn(),
  };
  const jwt = { signAsync: vi.fn(async () => 'signed-token') };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        LimiteLoginService,
        { provide: getRepositoryToken(User), useValue: repo },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('login', () => {
    const storedUser = async (overrides: Partial<User> = {}) => ({
      id: 'uuid-1',
      username: 'bill',
      role: Role.INSPECTOR,
      activo: true,
      versionSesion: 2,
      password: await bcrypt.hash('secret123', 4),
      ...overrides,
    });

    it('devuelve token y datos del usuario con credenciales correctas', async () => {
      repo.findOne.mockResolvedValue(await storedUser());

      const result = await service.login({ username: 'bill', password: 'secret123' });

      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'uuid-1', username: 'bill', role: Role.INSPECTOR, ver: 2 });
      expect(result).toEqual({
        accessToken: 'signed-token',
        user: { id: 'uuid-1', username: 'bill', role: Role.INSPECTOR },
      });
    });

    it('rechaza contraseña incorrecta', async () => {
      repo.findOne.mockResolvedValue(await storedUser());
      await expect(service.login({ username: 'bill', password: 'otra' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rechaza usuario inexistente con el mismo error', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.login({ username: 'nadie', password: 'secret123' })).rejects.toThrow(
        'Usuario o contraseña incorrectos',
      );
    });

    it('rechaza usuario desactivado', async () => {
      repo.findOne.mockResolvedValue(await storedUser({ activo: false }));
      await expect(service.login({ username: 'bill', password: 'secret123' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('RF-SEG-01: tras 5 fallos bloquea al usuario aunque luego use la contraseña correcta', async () => {
      repo.findOne.mockResolvedValue(await storedUser());
      for (let i = 0; i < 5; i++) {
        await expect(service.login({ username: 'bill', password: 'otra' }, '1.1.1.1')).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
      }
      repo.findOne.mockClear();
      await expect(service.login({ username: 'bill', password: 'secret123' }, '2.2.2.2')).rejects.toMatchObject({
        status: 429,
      });
      // No llega a consultar la base ni a comparar la contraseña
      expect(repo.findOne).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('RF-SEG-03: un usuario inexistente también se bloquea, con el mismo mensaje', async () => {
      repo.findOne.mockResolvedValue(null);
      for (let i = 0; i < 5; i++) {
        await expect(service.login({ username: 'nadie', password: 'x' }, '1.1.1.1')).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
      }
      await expect(service.login({ username: 'nadie', password: 'x' }, '1.1.1.1')).rejects.toThrow(
        'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.',
      );
    });
  });

  describe('cambiarPassword (RF-36)', () => {
    const conPassword = async () => ({
      id: 'uuid-1',
      username: 'bill',
      role: Role.INSPECTOR,
      versionSesion: 3,
      password: await bcrypt.hash('secret123', 4),
    });

    it('guarda la nueva contraseña hasheada, sube la versión de sesión y devuelve un token nuevo', async () => {
      repo.findOne.mockResolvedValue(await conPassword());

      const result = await service.cambiarPassword('uuid-1', { actual: 'secret123', nueva: 'otraClave99' });

      const [id, cambios] = repo.update.mock.calls[0] as [string, { password: string; versionSesion: number }];
      expect(id).toBe('uuid-1');
      expect(cambios.versionSesion).toBe(4);
      expect(await bcrypt.compare('otraClave99', cambios.password)).toBe(true);
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'uuid-1', username: 'bill', role: Role.INSPECTOR, ver: 4 });
      expect(result).toEqual({ accessToken: 'signed-token' });
    });

    it('rechaza con 400 (no 401) si la contraseña actual es incorrecta', async () => {
      repo.findOne.mockResolvedValue(await conPassword());
      await expect(service.cambiarPassword('uuid-1', { actual: 'mala', nueva: 'otraClave99' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('rechaza una contraseña nueva igual a la actual', async () => {
      repo.findOne.mockResolvedValue(await conPassword());
      await expect(service.cambiarPassword('uuid-1', { actual: 'secret123', nueva: 'secret123' })).rejects.toThrow(
        'distinta',
      );
    });
  });
});
