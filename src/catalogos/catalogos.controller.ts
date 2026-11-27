import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PermisoAlguno } from '../permisos/permiso.decorator.js';
import { Curso, Instructor, Proyecto } from './catalogo.entity.js';
import { CatalogoService } from './catalogo.service.js';
import { CreateItemCatalogoDto } from './dto/create-item-catalogo.dto.js';

// Quien registra o edita OT de Personas necesita elegir de estos catálogos aunque no
// tenga su módulo. Por confirmar: hoy quien crea OT también puede dar de alta un ítem
// desde el formulario (igual que con las empresas).

@Controller('proyectos')
export class ProyectosController {
  private readonly service: CatalogoService;
  constructor(@InjectRepository(Proyecto) repo: Repository<Proyecto>) {
    this.service = new CatalogoService(repo, 'Ya existe un proyecto con ese nombre');
  }

  @PermisoAlguno(['empresa', 'ver'], ['ot_persona', 'crear'], ['ot_persona', 'editar'])
  @Get()
  findAll(@Query('q') q?: string) {
    return this.service.findAll(q);
  }

  @PermisoAlguno(['empresa', 'crear'], ['ot_persona', 'crear'])
  @Post()
  create(@Body() { nombre }: CreateItemCatalogoDto) {
    return this.service.create(nombre);
  }
}

@Controller('cursos')
export class CursosController {
  private readonly service: CatalogoService;
  constructor(@InjectRepository(Curso) repo: Repository<Curso>) {
    this.service = new CatalogoService(repo, 'Ya existe un curso con ese nombre');
  }

  @PermisoAlguno(['curso', 'ver'], ['ot_persona', 'crear'], ['ot_persona', 'editar'])
  @Get()
  findAll(@Query('q') q?: string) {
    return this.service.findAll(q);
  }

  @PermisoAlguno(['curso', 'crear'], ['ot_persona', 'crear'])
  @Post()
  create(@Body() { nombre }: CreateItemCatalogoDto) {
    return this.service.create(nombre);
  }
}

@Controller('instructores')
export class InstructoresController {
  private readonly service: CatalogoService;
  constructor(@InjectRepository(Instructor) repo: Repository<Instructor>) {
    this.service = new CatalogoService(repo, 'Ya existe un instructor con ese nombre');
  }

  @PermisoAlguno(['curso', 'ver'], ['ot_persona', 'crear'], ['ot_persona', 'editar'])
  @Get()
  findAll(@Query('q') q?: string) {
    return this.service.findAll(q);
  }

  @PermisoAlguno(['curso', 'crear'], ['ot_persona', 'crear'])
  @Post()
  create(@Body() { nombre }: CreateItemCatalogoDto) {
    return this.service.create(nombre);
  }
}
