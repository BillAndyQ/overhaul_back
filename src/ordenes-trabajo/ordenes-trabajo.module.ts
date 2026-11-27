import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { OtEquiposController } from './ot-equipos.controller.js';
import { OtEquiposService } from './ot-equipos.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrdenTrabajo, OtEquipo])],
  controllers: [OtEquiposController],
  providers: [OtEquiposService],
})
export class OrdenesTrabajoModule {}
