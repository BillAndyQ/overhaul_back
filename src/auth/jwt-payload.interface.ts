import { Role } from './enums/role.enum.js';

export interface JwtPayload {
  sub: string;
  username: string;
  role: Role;
  /** Versión de sesión del usuario al emitir el token (ver User.versionSesion). */
  ver?: number;
}
