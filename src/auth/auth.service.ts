import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { QueryFailedError, Repository } from 'typeorm';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UserAuthDto } from './dto/user-auth.dto.js';
import { User } from './entities/user.entity.js';
import { JwtPayload } from './jwt-payload.interface.js';

export const SALT_ROUNDS = 10;
const PG_UNIQUE_VIOLATION = '23505';
const INVALID_CREDENTIALS = 'Usuario o contraseña incorrectos';
// Hash de relleno: si el usuario no existe igual se ejecuta bcrypt, para que el
// tiempo de respuesta no revele qué usernames existen.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', SALT_ROUNDS);

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async login({ username, password }: UserAuthDto) {
    const user = await this.userRepository.findOne({
      where: { username },
      select: { id: true, username: true, role: true, activo: true, password: true },
    });

    const isMatch = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    // Mismo mensaje en todos los casos para no revelar si el usuario existe
    if (!user || !isMatch || !user.activo) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const payload: JwtPayload = { sub: user.id, username: user.username, role: user.role };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: { id: user.id, username: user.username, role: user.role },
    };
  }

  async me(id: string) {
    const user = await this.userRepository.findOneBy({ id });
    if (!user || !user.activo) {
      throw new UnauthorizedException('Usuario no disponible');
    }
    return { id: user.id, username: user.username, role: user.role };
  }

  async register({ username, password, role }: RegisterUserDto) {
    const exists = await this.userRepository.existsBy({ username });
    if (exists) {
      throw new ConflictException('El username ya está en uso');
    }

    const user = this.userRepository.create({
      username,
      password: await bcrypt.hash(password, SALT_ROUNDS),
      role,
    });

    try {
      const saved = await this.userRepository.save(user);
      return { id: saved.id, username: saved.username, role: saved.role, createdAt: saved.createdAt };
    } catch (error) {
      // carrera: otro request registró el mismo username entre el check y el insert
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException('El username ya está en uso');
      }
      throw error;
    }
  }
}
