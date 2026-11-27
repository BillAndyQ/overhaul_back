import { Controller, Get } from '@nestjs/common';
import { Permiso } from '../permisos/permiso.decorator.js';
import { DashboardEquiposService } from './dashboard-equipos.service.js';

/** Dashboard de OT Equipos (RF-DE-XX). Permiso propio: módulo `dashboard_equipo`. */
@Controller('dashboard-equipos')
export class DashboardEquiposController {
  constructor(private readonly service: DashboardEquiposService) {}

  /** RF-DE-01: total de OT de Equipos registradas. */
  @Permiso('dashboard_equipo', 'ver')
  @Get('resumen')
  resumen() {
    return this.service.resumen();
  }
}
