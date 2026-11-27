import { Controller, Get, Query } from '@nestjs/common';
import { Permiso } from '../permisos/permiso.decorator.js';
import { DashboardEquiposService } from './dashboard-equipos.service.js';
import { PeriodoDashboardDto } from './dto/periodo-dashboard.dto.js';

/** Dashboard de OT Equipos (RF-DE-XX). Permiso propio: módulo `dashboard_equipo`. */
@Controller('dashboard-equipos')
export class DashboardEquiposController {
  constructor(private readonly service: DashboardEquiposService) {}

  /** Indicadores del periodo (RF-DE-03): ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD, por fecha de registro (Lima). */
  @Permiso('dashboard_equipo', 'ver')
  @Get('resumen')
  resumen(@Query() periodo: PeriodoDashboardDto) {
    return this.service.resumen(periodo);
  }
}
