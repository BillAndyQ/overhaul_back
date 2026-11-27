import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { CamposProtegidos } from '../permisos/campos-protegidos.decorator.js';
import { Permiso, PermisoAlguno } from '../permisos/permiso.decorator.js';
import { BuscarCertificadosDto } from './dto/buscar-certificados.dto.js';
import { CreateOtPersonasDto } from './dto/create-ot-personas.dto.js';
import { HistorialPersonaDto } from './dto/historial-persona.dto.js';
import { ListarOtPeriodoDto } from './dto/listar-ot-periodo.dto.js';
import { UpdateOtPersonasDto } from './dto/update-ot-personas.dto.js';
import { OtPersonasService } from './ot-personas.service.js';

@CamposProtegidos('ot_persona')
@Controller('ot-personas')
export class OtPersonasController {
  constructor(private readonly service: OtPersonasService) {}

  /** Modalidades y certificadoras para el formulario. */
  @PermisoAlguno(['ot_persona', 'crear'], ['ot_persona', 'editar'])
  @Get('opciones')
  opciones() {
    return this.service.opciones();
  }

  /** Sugiere el N° de veces y completa nombres a partir del DNI. Va antes de :id. */
  @PermisoAlguno(['ot_persona', 'crear'], ['ot_persona', 'editar'])
  @Get('historial')
  historial(@Query() { dni, cursoId, excluirOtId }: HistorialPersonaDto) {
    return this.service.historial(dni, cursoId, excluirOtId);
  }

  /** RF-15: registrar OT de Personas. */
  @Permiso('ot_persona', 'crear')
  @Post()
  create(@Body() dto: CreateOtPersonasDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user.sub);
  }

  @Permiso('ot_persona', 'ver')
  @Get()
  findAll(@Query() { page, limit, desde, hasta }: ListarOtPeriodoDto) {
    return this.service.findAll(page, limit, { desde, hasta });
  }

  /** RF-21: buscar certificados por DNI, nombre, empresa, RUC o N° OT. Va antes de :id. */
  @Permiso('ot_persona', 'ver')
  @Get('certificados')
  buscarCertificados(@Query() { q, page, limit }: BuscarCertificadosDto) {
    return this.service.buscarCertificados(q, page, limit);
  }

  @Permiso('ot_persona', 'ver')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  /** Editar cabecera y participantes (solo OT abiertas). */
  @Permiso('ot_persona', 'editar')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOtPersonasDto) {
    return this.service.update(id, dto);
  }
}
