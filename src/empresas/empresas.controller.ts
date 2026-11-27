import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { PermisoAlguno } from '../permisos/permiso.decorator.js';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { EmpresasService } from './empresas.service.js';

@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresasService: EmpresasService) {}

  // Quien puede crear OT necesita elegir la empresa aunque no tenga el módulo Empresas
  @PermisoAlguno(['empresa', 'ver'], ['ot_equipo', 'crear'], ['ot_persona', 'crear'])
  @Get()
  findAll(@Query('q') q?: string) {
    return this.empresasService.findAll(q);
  }

  // Por confirmar: hoy quien crea OT también puede registrar una empresa nueva desde el formulario
  @PermisoAlguno(['empresa', 'crear'], ['ot_equipo', 'crear'], ['ot_persona', 'crear'])
  @Post()
  create(@Body() dto: CreateEmpresaDto) {
    return this.empresasService.create(dto);
  }
}
