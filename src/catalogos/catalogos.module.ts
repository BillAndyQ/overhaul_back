import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Curso, Instructor, Proyecto } from './catalogo.entity.js';
import { CursosController, InstructoresController, ProyectosController } from './catalogos.controller.js';

/** Catálogos mínimos de OT Personas: proyectos, cursos e instructores. */
@Module({
  imports: [TypeOrmModule.forFeature([Proyecto, Curso, Instructor])],
  controllers: [ProyectosController, CursosController, InstructoresController],
})
export class CatalogosModule {}
