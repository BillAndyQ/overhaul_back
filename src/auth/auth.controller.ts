import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { Roles } from './decorators/roles.decorator.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UserAuthDto } from './dto/user-auth.dto.js';
import { Role } from './enums/role.enum.js';
import type { JwtPayload } from './jwt-payload.interface.js';
import { permisosDeRol } from '../permisos/permisos.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: UserAuthDto) {
    return this.authService.login(dto);
  }

  /** Datos del usuario autenticado (para que el frontend sepa quién es y su rol). */
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.authService.me(user.sub);
  }

  /** RF-02: módulos, acciones y campos permitidos para el rol del usuario. */
  @Get('permisos')
  permisos(@CurrentUser() user: JwtPayload) {
    return permisosDeRol(user.role);
  }

  /** Provisional hasta RF-36 (gestión de usuarios): solo el superadmin crea usuarios. */
  @Roles(Role.SUPERADMIN)
  @Post('register')
  register(@Body() dto: RegisterUserDto) {
    return this.authService.register(dto);
  }
}
