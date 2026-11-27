import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Permiso, PermisoAlguno } from '../permisos/permiso.decorator.js';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { ListEmpresasDto } from './dto/list-empresas.dto.js';
import { UpdateEmpresaDto } from './dto/update-empresa.dto.js';
import { EmpresasService } from './empresas.service.js';

@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresasService: EmpresasService) {}

  /** Empresas activas para elegir en una OT; quien crea o edita OT la necesita aunque no tenga el módulo Empresas. */
  @PermisoAlguno(
    ['empresa', 'ver'],
    ['ot_equipo', 'crear'],
    ['ot_equipo', 'editar'],
    ['ot_persona', 'crear'],
    ['ot_persona', 'editar'],
  )
  @Get()
  findAll(@Query('q') q?: string) {
    return this.empresasService.findAll(q);
  }

  /** RF-31: listado paginado de la pantalla de Empresas (incluye inactivas y cantidad de OT). Va antes de :id. */
  @Permiso('empresa', 'ver')
  @Get('lista')
  listar(@Query() { q, estado, page, limit }: ListEmpresasDto) {
    return this.empresasService.listar(q, estado ?? 'activas', page, limit);
  }

  // Por confirmar: hoy quien crea OT también puede registrar una empresa nueva desde el formulario
  @PermisoAlguno(['empresa', 'crear'], ['ot_equipo', 'crear'], ['ot_persona', 'crear'])
  @Post()
  create(@Body() dto: CreateEmpresaDto) {
    return this.empresasService.create(dto);
  }

  /** RF-31: editar razón social, RUC o activar/desactivar. */
  @Permiso('empresa', 'editar')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEmpresaDto) {
    return this.empresasService.update(id, dto);
  }
}
