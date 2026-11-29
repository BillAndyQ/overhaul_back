import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { CambiarPasswordDto } from './dto/cambiar-password.dto.js';
import { UserAuthDto } from './dto/user-auth.dto.js';
import { User } from './entities/user.entity.js';
import { JwtPayload } from './jwt-payload.interface.js';
import { LimiteLoginService } from './limite-login.service.js';

export const SALT_ROUNDS = 10;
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
    private readonly limiteLogin: LimiteLoginService,
  ) {}

  private firmar(user: Pick<User, 'id' | 'username' | 'role' | 'versionSesion'>) {
    const payload: JwtPayload = { sub: user.id, username: user.username, role: user.role, ver: user.versionSesion };
    return this.jwtService.signAsync(payload);
  }

  /** `ip`: la del visitante, para el límite de intentos por IP (RF-SEG-02). */
  async login({ username, password }: UserAuthDto, ip = 'desconocida') {
    // RF-SEG-01/02: bloqueado = 429 sin comprobar la contraseña (ni la correcta entra)
    this.limiteLogin.verificar(username, ip);

    const user = await this.userRepository.findOne({
      where: { username },
      select: { id: true, username: true, role: true, activo: true, password: true, versionSesion: true },
    });

    const isMatch = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    // Mismo mensaje en todos los casos para no revelar si el usuario existe
    if (!user || !isMatch || !user.activo) {
      this.limiteLogin.registrarFallo(username, ip);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    this.limiteLogin.registrarExito(username);

    return {
      accessToken: await this.firmar(user),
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

  /**
   * RF-36: el usuario cambia su propia contraseña. Cierra sus demás sesiones y devuelve un
   * token nuevo para la sesión actual. Una contraseña actual incorrecta responde 400 (no 401,
   * que el frontend interpreta como sesión vencida).
   */
  async cambiarPassword(id: string, { actual, nueva }: CambiarPasswordDto) {
    const user = await this.userRepository.findOne({
      where: { id },
      select: { id: true, username: true, role: true, password: true, versionSesion: true },
    });
    if (!user) throw new UnauthorizedException('Usuario no disponible');

    if (!(await bcrypt.compare(actual, user.password))) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }
    if (actual === nueva) {
      throw new BadRequestException('La contraseña nueva debe ser distinta de la actual');
    }

    const versionSesion = user.versionSesion + 1;
    await this.userRepository.update(id, { password: await bcrypt.hash(nueva, SALT_ROUNDS), versionSesion });
    return { accessToken: await this.firmar({ id: user.id, username: user.username, role: user.role, versionSesion }) };
  }
}
