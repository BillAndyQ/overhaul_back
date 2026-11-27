import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { ILike, Not, QueryFailedError, Repository } from 'typeorm';
import { SALT_ROUNDS } from '../auth/auth.service.js';
import { User } from '../auth/entities/user.entity.js';
import { Role } from '../auth/enums/role.enum.js';
import { CreateUsuarioDto, UpdateUsuarioDto } from './dto/usuario.dto.js';

const PG_UNIQUE_VIOLATION = '23505';
const USUARIO_EN_USO = 'Ese nombre de usuario ya está en uso';

/** Escapa los comodines de LIKE para que se busquen como texto literal. */
const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

const resumen = (u: User) => ({
  id: u.id,
  username: u.username,
  role: u.role,
  activo: u.activo,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

/**
 * RF-36: gestión de usuarios (hoy solo el superadmin, ver permisos.config.ts).
 * La cuenta superadmin no se crea ni se modifica aquí: es técnica y se maneja con el seed.
 */
@Injectable()
export class UsuariosService {
  constructor(@InjectRepository(User) private readonly repo: Repository<User>) {}

  async listar(q: string | undefined, estado: 'activos' | 'inactivos' | 'todos', page: number, limit: number) {
    const qb = this.repo.createQueryBuilder('u').where('u.role <> :superadmin', { superadmin: Role.SUPERADMIN });
    if (estado !== 'todos') qb.andWhere('u.activo = :activo', { activo: estado === 'activos' });
    const texto = q?.trim();
    if (texto) qb.andWhere('u.username ILIKE :texto', { texto: `%${escaparLike(texto)}%` });

    const [usuarios, total] = await qb
      .orderBy('u.activo', 'DESC')
      .addOrderBy('u.username', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data: usuarios.map(resumen), total, page, limit };
  }

  /** Nombre de usuario libre, sin distinguir mayúsculas ("Admin" y "admin" se confundirían al ingresar). */
  private async verificarNombreLibre(username: string, exceptoId?: string) {
    const existe = await this.repo.existsBy({
      username: ILike(escaparLike(username)),
      ...(exceptoId ? { id: Not(exceptoId) } : {}),
    });
    if (existe) throw new ConflictException(USUARIO_EN_USO);
  }

  private async guardar(user: User) {
    try {
      return resumen(await this.repo.save(user));
    } catch (error) {
      // Carrera: otro usuario tomó el mismo nombre entre la verificación y el guardado
      if (error instanceof QueryFailedError && (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(USUARIO_EN_USO);
      }
      throw error;
    }
  }

  /** Busca un usuario que se pueda gestionar (no el superadmin). */
  private async gestionable(id: string) {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException('El usuario no existe');
    if (user.role === Role.SUPERADMIN) {
      throw new ForbiddenException('La cuenta superadmin no se modifica desde esta pantalla');
    }
    return user;
  }

  async crear({ username, password, role }: CreateUsuarioDto) {
    await this.verificarNombreLibre(username);
    return this.guardar(this.repo.create({ username, role, password: await bcrypt.hash(password, SALT_ROUNDS) }));
  }

  /** Cambia nombre, rol o estado. El guard aplica el cambio de rol o la desactivación de inmediato. */
  async actualizar(id: string, dto: UpdateUsuarioDto) {
    if (dto.username === undefined && dto.role === undefined && dto.activo === undefined) {
      throw new BadRequestException('No hay cambios que guardar');
    }
    const user = await this.gestionable(id);
    if (dto.username !== undefined && dto.username !== user.username) {
      await this.verificarNombreLibre(dto.username, id);
      user.username = dto.username;
    }
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.activo !== undefined) user.activo = dto.activo;
    return this.guardar(user);
  }

  /** Restablece la contraseña y cierra todas las sesiones abiertas del usuario. */
  async restablecerPassword(id: string, password: string) {
    const user = await this.gestionable(id);
    await this.repo.update(id, {
      password: await bcrypt.hash(password, SALT_ROUNDS),
      versionSesion: user.versionSesion + 1,
    });
  }
}
