import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { OtEquipoArchivo } from './entities/ot-equipo-archivo.entity.js';
import { OtEquiposArchivosController } from './archivos/ot-equipos-archivos.controller.js';
import { OtEquiposArchivosService } from './archivos/ot-equipos-archivos.service.js';
import { OtEquiposController } from './ot-equipos.controller.js';
import { OtEquiposService } from './ot-equipos.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrdenTrabajo, OtEquipo, OtEquipoArchivo])],
  controllers: [OtEquiposController, OtEquiposArchivosController],
  providers: [OtEquiposService, OtEquiposArchivosService],
})
export class OrdenesTrabajoModule {}
