import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { CambiarPasswordDto } from './dto/cambiar-password.dto.js';
import { UserAuthDto } from './dto/user-auth.dto.js';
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

  /** RF-36: cualquier usuario cambia su propia contraseña; devuelve un token nuevo. */
  @Patch('password')
  cambiarPassword(@CurrentUser() user: JwtPayload, @Body() dto: CambiarPasswordDto) {
    return this.authService.cambiarPassword(user.sub, dto);
  }
}
