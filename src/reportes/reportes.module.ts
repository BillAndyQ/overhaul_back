import { Module } from '@nestjs/common';
import { IngresosService } from './ingresos.service.js';
import { ReportesController } from './reportes.controller.js';
import { ReportesService } from './reportes.service.js';
import { SeguimientoController } from './seguimiento.controller.js';
import { SeguimientoService } from './seguimiento.service.js';

@Module({
  controllers: [ReportesController, SeguimientoController],
  providers: [IngresosService, ReportesService, SeguimientoService],
})
export class ReportesModule {}
