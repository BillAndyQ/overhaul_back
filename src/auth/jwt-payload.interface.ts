import { Role } from './enums/role.enum.js';

export interface JwtPayload {
  sub: string;
  username: string;
  role: Role;
}
