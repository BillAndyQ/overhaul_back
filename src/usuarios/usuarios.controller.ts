import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Permiso } from '../permisos/permiso.decorator.js';
import { CreateUsuarioDto, ListUsuariosDto, RestablecerPasswordDto, UpdateUsuarioDto } from './dto/usuario.dto.js';
import { UsuariosService } from './usuarios.service.js';

/** RF-36: gestión de usuarios. Permisos en el módulo `usuario` de permisos.config.ts (hoy, solo superadmin). */
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly service: UsuariosService) {}

  @Permiso('usuario', 'ver')
  @Get()
  listar(@Query() { q, estado, page, limit }: ListUsuariosDto) {
    return this.service.listar(q, estado ?? 'activos', page, limit);
  }

  @Permiso('usuario', 'crear')
  @Post()
  crear(@Body() dto: CreateUsuarioDto) {
    return this.service.crear(dto);
  }

  @Permiso('usuario', 'editar')
  @Patch(':id')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUsuarioDto) {
    return this.service.actualizar(id, dto);
  }

  /** Restablece la contraseña; las sesiones abiertas de ese usuario se cierran. */
  @Permiso('usuario', 'editar')
  @Put(':id/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  restablecerPassword(@Param('id', ParseUUIDPipe) id: string, @Body() { password }: RestablecerPasswordDto) {
    return this.service.restablecerPassword(id, password);
  }
}
