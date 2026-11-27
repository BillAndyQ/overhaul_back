import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { Role } from '../../auth/enums/role.enum.js';
import { ListOtDto } from '../../ordenes-trabajo/dto/list-ot.dto.js';

/** Roles que se pueden asignar desde la pantalla. El superadmin es una cuenta técnica (seed). */
export const ROLES_ASIGNABLES = [Role.ADMIN, Role.INSPECTOR, Role.GERENTE, Role.CONTADOR] as const;
const MENSAJE_ROL = 'Seleccione un rol: administrador, inspector, gerente o contador';

const PasswordNueva = () => (target: object, key: string) => {
  IsString()(target, key);
  MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })(target, key);
  MaxLength(72, { message: 'La contraseña puede tener como máximo 72 caracteres' })(target, key);
};

const NombreUsuario = () => (target: object, key: string) => {
  Trim()(target, key);
  IsString()(target, key);
  MinLength(3, { message: 'El usuario debe tener al menos 3 caracteres' })(target, key);
  MaxLength(50, { message: 'El usuario puede tener como máximo 50 caracteres' })(target, key);
};

/** RF-36: crear un usuario. */
export class CreateUsuarioDto {
  @NombreUsuario()
  username: string;

  @PasswordNueva()
  password: string;

  @IsIn(ROLES_ASIGNABLES, { message: MENSAJE_ROL })
  role: Role;
}

/** RF-36: editar usuario, rol o estado (solo los campos enviados). */
export class UpdateUsuarioDto {
  @IsOptional()
  @NombreUsuario()
  username?: string;

  @IsOptional()
  @IsIn(ROLES_ASIGNABLES, { message: MENSAJE_ROL })
  role?: Role;

  @IsOptional()
  @IsBoolean({ message: 'Indique si el usuario está activo' })
  activo?: boolean;
}

/** RF-36: restablecer la contraseña de otro usuario. */
export class RestablecerPasswordDto {
  @PasswordNueva()
  password: string;
}

/** RF-36: listado de la pantalla de Usuarios. */
export class ListUsuariosDto extends ListOtDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  q?: string;

  @IsOptional()
  @IsIn(['activos', 'inactivos', 'todos'], { message: 'Estado no válido' })
  estado?: 'activos' | 'inactivos' | 'todos';
}
