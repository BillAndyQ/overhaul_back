import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { User } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';

describe('AuthService', () => {
  let service: AuthService;
  const repo = {
    existsBy: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((u: Partial<User>) => u),
    save: vi.fn(async (u: Partial<User>) => ({ ...u, id: 'uuid-1', createdAt: new Date() })),
  };
  const jwt = { signAsync: vi.fn(async () => 'signed-token') };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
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
      password: await bcrypt.hash('secret123', 4),
      ...overrides,
    });

    it('devuelve token y datos del usuario con credenciales correctas', async () => {
      repo.findOne.mockResolvedValue(await storedUser());

      const result = await service.login({ username: 'bill', password: 'secret123' });

      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'uuid-1', username: 'bill', role: Role.INSPECTOR });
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
  });

  describe('register', () => {
    it('registra un usuario con password hasheado y sin devolverlo', async () => {
      repo.existsBy.mockResolvedValue(false);

      const result = await service.register({ username: 'bill', password: 'secret123', role: Role.ADMIN });

      const saved = repo.save.mock.calls[0][0];
      expect(saved.password).not.toBe('secret123');
      expect(saved.role).toBe(Role.ADMIN);
      expect(result).toMatchObject({ id: 'uuid-1', username: 'bill', role: Role.ADMIN });
      expect(result).not.toHaveProperty('password');
    });

    it('lanza ConflictException si el username existe', async () => {
      repo.existsBy.mockResolvedValue(true);
      await expect(
        service.register({ username: 'bill', password: 'secret123', role: Role.CONTADOR }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });
});
