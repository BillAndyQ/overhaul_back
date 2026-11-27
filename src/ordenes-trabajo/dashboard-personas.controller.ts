import { Controller, Get, Query } from '@nestjs/common';
import { Permiso } from '../permisos/permiso.decorator.js';
import { DashboardPersonasService } from './dashboard-personas.service.js';
import { PeriodoDashboardDto } from './dto/periodo-dashboard.dto.js';

/** Dashboard de OT Personas (RF-DP-XX). Permiso propio: módulo `dashboard_persona`. */
@Controller('dashboard-personas')
export class DashboardPersonasController {
  constructor(private readonly service: DashboardPersonasService) {}

  /** Indicadores del periodo: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD, por fecha del curso. */
  @Permiso('dashboard_persona', 'ver')
  @Get('resumen')
  resumen(@Query() periodo: PeriodoDashboardDto) {
    return this.service.resumen(periodo);
  }
}
