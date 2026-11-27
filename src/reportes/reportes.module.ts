import { Module } from '@nestjs/common';
import { IngresosService } from './ingresos.service.js';
import { ReportesController } from './reportes.controller.js';
import { ReportesService } from './reportes.service.js';

@Module({
  controllers: [ReportesController],
  providers: [IngresosService, ReportesService],
})
export class ReportesModule {}
