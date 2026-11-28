import { Module } from '@nestjs/common';
import { ReclamacionesThrottlerGuard } from '../reclamaciones/reclamaciones-throttler.guard.js';
import { ConsultaPublicaController } from './consulta-publica.controller.js';
import { ConsultaPublicaService } from './consulta-publica.service.js';

/** Consultas públicas de la web corporativa. Usa el ThrottlerModule (global) de reclamaciones. */
@Module({
  controllers: [ConsultaPublicaController],
  providers: [ConsultaPublicaService, ReclamacionesThrottlerGuard],
})
export class ConsultaPublicaModule {}
