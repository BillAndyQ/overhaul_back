import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ListarOtPeriodoDto } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { Permiso } from '../permisos/permiso.decorator.js';
import { ReportesService } from './reportes.service.js';
import { nombreArchivo } from './textos.js';

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Reportes (RF-37 a RF-44): ?desde&hasta (AAAA-MM-DD, inclusivas). Los ven Gerente y Contador. */
@Controller('reportes')
export class ReportesController {
  constructor(private readonly service: ReportesService) {}

  /** RF-37: equipos facturados (por fecha de factura), paginado, con totales en soles. */
  @Permiso('reporte', 'ver')
  @Get('equipos-facturados')
  equiposFacturados(@Query() { desde, hasta, page, limit }: ListarOtPeriodoDto) {
    return this.service.equiposFacturados({ desde, hasta }, page, limit);
  }

  /** RF-37 en Excel: todas las filas del periodo. */
  @Permiso('reporte', 'ver')
  @Get('equipos-facturados/excel')
  async equiposFacturadosExcel(@Query() { desde, hasta }: ListarOtPeriodoDto, @Res() res: Response) {
    const archivo = await this.service.equiposFacturadosExcel({ desde, hasta });
    res
      .set({
        'Content-Type': TIPO_XLSX,
        'Content-Disposition': `attachment; filename="${nombreArchivo('equipos-facturados', desde, hasta)}"`,
        'Content-Length': String(archivo.length),
        'Cache-Control': 'no-store',
      })
      .send(archivo);
  }
}
