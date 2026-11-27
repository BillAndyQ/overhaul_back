import { Controller, Get, Query } from '@nestjs/common';
import { Permiso } from '../permisos/permiso.decorator.js';
import { DashboardFacturasService } from './dashboard-facturas.service.js';
import { DashboardFacturasDto } from './dto/dashboard-facturas.dto.js';

/** Dashboard de Facturación (RF-DF-XX). Permiso propio: módulo `dashboard_factura`. */
@Controller('dashboard-facturas')
export class DashboardFacturasController {
  constructor(private readonly service: DashboardFacturasService) {}

  /** Indicadores: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (fecha de factura) &tipo=equipos|personas. */
  @Permiso('dashboard_factura', 'ver')
  @Get('resumen')
  resumen(@Query() { desde, hasta, tipo }: DashboardFacturasDto) {
    return this.service.resumen({ desde, hasta, tipo });
  }
}
