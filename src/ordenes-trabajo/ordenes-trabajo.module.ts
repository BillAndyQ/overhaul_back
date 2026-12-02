import { Module } from '@nestjs/common';
import { DashboardEquiposController } from './dashboard-equipos.controller.js';
import { DashboardEquiposService } from './dashboard-equipos.service.js';
import { DashboardPersonasController } from './dashboard-personas.controller.js';
import { DashboardPersonasService } from './dashboard-personas.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { OtEquipoArchivo } from './entities/ot-equipo-archivo.entity.js';
import { OtPersona } from './entities/ot-persona.entity.js';
import { OtPersonaArchivo } from './entities/ot-persona-archivo.entity.js';
import { OtPersonasArchivosController } from './archivos/ot-personas-archivos.controller.js';
import { OtPersonasArchivosService } from './archivos/ot-personas-archivos.service.js';
import { OtEquiposArchivosController } from './archivos/ot-equipos-archivos.controller.js';
import { OtEquiposArchivosService } from './archivos/ot-equipos-archivos.service.js';
import { RevisionArchivosService } from './archivos/revision-archivos.service.js';
import { OtEquiposController } from './ot-equipos.controller.js';
import { OtEquiposService } from './ot-equipos.service.js';
import { OtPersonasController } from './ot-personas.controller.js';
import { OtPersonasService } from './ot-personas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrdenTrabajo, OtEquipo, OtEquipoArchivo, OtPersona, OtPersonaArchivo])],
  controllers: [DashboardEquiposController, DashboardPersonasController, OtEquiposController, OtEquiposArchivosController, OtPersonasController, OtPersonasArchivosController],
  providers: [DashboardEquiposService, DashboardPersonasService, OtEquiposService, OtEquiposArchivosService, OtPersonasService, OtPersonasArchivosService, RevisionArchivosService],
})
export class OrdenesTrabajoModule {}
