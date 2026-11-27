import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { OtEquipoArchivo } from './entities/ot-equipo-archivo.entity.js';
import { OtPersona } from './entities/ot-persona.entity.js';
import { OtEquiposArchivosController } from './archivos/ot-equipos-archivos.controller.js';
import { OtEquiposArchivosService } from './archivos/ot-equipos-archivos.service.js';
import { OtEquiposController } from './ot-equipos.controller.js';
import { OtEquiposService } from './ot-equipos.service.js';
import { OtPersonasController } from './ot-personas.controller.js';
import { OtPersonasService } from './ot-personas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrdenTrabajo, OtEquipo, OtEquipoArchivo, OtPersona])],
  controllers: [OtEquiposController, OtEquiposArchivosController, OtPersonasController],
  providers: [OtEquiposService, OtEquiposArchivosService, OtPersonasService],
})
export class OrdenesTrabajoModule {}
