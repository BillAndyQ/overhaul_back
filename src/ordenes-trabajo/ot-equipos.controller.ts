import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { CamposProtegidos } from '../permisos/campos-protegidos.decorator.js';
import { Permiso, PermisoAlguno } from '../permisos/permiso.decorator.js';
import { CreateOtEquiposDto } from './dto/create-ot-equipos.dto.js';
import { BuscarEquiposDto } from './dto/buscar-equipos.dto.js';
import { ListarOtPeriodoDto } from './dto/listar-ot-periodo.dto.js';
import { UpdateOtEquiposDto } from './dto/update-ot-equipos.dto.js';
import { OtEquiposService } from './ot-equipos.service.js';

@CamposProtegidos('ot_equipo')
@Controller('ot-equipos')
export class OtEquiposController {
  constructor(private readonly service: OtEquiposService) {}

  /** Inspectores, certificadoras y tipos de servicio para el formulario. */
  @PermisoAlguno(['ot_equipo', 'crear'], ['ot_equipo', 'editar'])
  @Get('opciones')
  opciones() {
    return this.service.opciones();
  }

  @Permiso('ot_equipo', 'crear')
  @Post()
  create(@Body() dto: CreateOtEquiposDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user.sub);
  }

  @Permiso('ot_equipo', 'ver')
  @Get()
  findAll(@Query() { page, limit, desde, hasta }: ListarOtPeriodoDto) {
    return this.service.findAll(page, limit, { desde, hasta });
  }

  /** RF-13: buscar equipos por placa, empresa, RUC o N° OT. Va antes de :id para no confundirse con un ID. */
  @Permiso('ot_equipo', 'ver')
  @Get('equipos')
  buscarEquipos(@Query() { q, page, limit }: BuscarEquiposDto) {
    return this.service.buscarEquipos(q, page, limit);
  }

  @Permiso('ot_equipo', 'ver')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  /** RF-10: editar cabecera y equipos (solo OT abiertas). */
  @Permiso('ot_equipo', 'editar')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOtEquiposDto) {
    return this.service.update(id, dto);
  }
}
