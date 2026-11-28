import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ListarOtPeriodoDto } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { PeriodoDashboardDto } from '../ordenes-trabajo/dto/periodo-dashboard.dto.js';
import { Permiso } from '../permisos/permiso.decorator.js';
import { IngresosDto } from './dto/ingresos.dto.js';
import { Corte } from './ingresos.js';
import { IngresosService } from './ingresos.service.js';
import { ReportesService } from './reportes.service.js';
import { nombreArchivo } from './textos.js';

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Reportes (RF-37 a RF-44): ?desde&hasta (AAAA-MM-DD, inclusivas). Los ven Gerente y Contador. */
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly service: ReportesService,
    private readonly ingresos: IngresosService,
  ) {}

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
    enviarExcel(res, await this.service.equiposFacturadosExcel({ desde, hasta }), nombreArchivo('equipos-facturados', desde, hasta));
  }

  /** RF-38: personas facturadas (por fecha de factura), paginado, con totales en soles. */
  @Permiso('reporte', 'ver')
  @Get('personas-facturadas')
  personasFacturadas(@Query() { desde, hasta, page, limit }: ListarOtPeriodoDto) {
    return this.service.personasFacturadas({ desde, hasta }, page, limit);
  }

  /** RF-38 en Excel: todas las filas del periodo. */
  @Permiso('reporte', 'ver')
  @Get('personas-facturadas/excel')
  async personasFacturadasExcel(@Query() { desde, hasta }: ListarOtPeriodoDto, @Res() res: Response) {
    enviarExcel(res, await this.service.personasFacturadasExcel({ desde, hasta }), nombreArchivo('personas-facturadas', desde, hasta));
  }

  /** RF-39: ingresos por empresa, matriz por mes o por año (?corte=mes|anio). */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-empresa')
  ingresosPorEmpresa(@Query() { desde, hasta, corte }: IngresosDto) {
    return this.ingresos.porEmpresa({ desde, hasta }, corte);
  }

  /** RF-39 en Excel: la matriz y una hoja de detalle. */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-empresa/excel')
  async ingresosPorEmpresaExcel(@Query() { desde, hasta, corte }: IngresosDto, @Res() res: Response) {
    enviarExcel(
      res,
      await this.ingresos.porEmpresaExcel({ desde, hasta }, corte),
      nombreArchivo(`ingresos-por-empresa-${corte === Corte.MES ? 'mensual' : 'anual'}`, desde, hasta),
    );
  }

  /** RF-41: ingresos por tipo de servicio (por ítem), matriz por mes o por año (?corte=mes|anio). */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-servicio')
  ingresosPorServicio(@Query() { desde, hasta, corte }: IngresosDto) {
    return this.ingresos.porServicio({ desde, hasta }, corte);
  }

  /** RF-41 en Excel: la matriz y una hoja de detalle. */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-servicio/excel')
  async ingresosPorServicioExcel(@Query() { desde, hasta, corte }: IngresosDto, @Res() res: Response) {
    enviarExcel(
      res,
      await this.ingresos.porServicioExcel({ desde, hasta }, corte),
      nombreArchivo(`ingresos-por-servicio-${corte === Corte.MES ? 'mensual' : 'anual'}`, desde, hasta),
    );
  }

  /** RF-42: ingresos por certificadora (por ítem), matriz por mes o por año (?corte=mes|anio). */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-certificadora')
  ingresosPorCertificadora(@Query() { desde, hasta, corte }: IngresosDto) {
    return this.ingresos.porCertificadora({ desde, hasta }, corte);
  }

  /** RF-42 en Excel: la matriz y una hoja de detalle. */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-certificadora/excel')
  async ingresosPorCertificadoraExcel(@Query() { desde, hasta, corte }: IngresosDto, @Res() res: Response) {
    enviarExcel(
      res,
      await this.ingresos.porCertificadoraExcel({ desde, hasta }, corte),
      nombreArchivo(`ingresos-por-certificadora-${corte === Corte.MES ? 'mensual' : 'anual'}`, desde, hasta),
    );
  }

  /** RF-40: ingresos por mes (una fila por mes del periodo), separados por tipo de OT. */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-mes')
  ingresosPorMes(@Query() { desde, hasta }: PeriodoDashboardDto) {
    return this.ingresos.porMes({ desde, hasta });
  }

  /** RF-40 en Excel. */
  @Permiso('reporte', 'ver')
  @Get('ingresos-por-mes/excel')
  async ingresosPorMesExcel(@Query() { desde, hasta }: PeriodoDashboardDto, @Res() res: Response) {
    enviarExcel(res, await this.ingresos.porMesExcel({ desde, hasta }), nombreArchivo('ingresos-por-mes', desde, hasta));
  }
}

/** Envía un .xlsx como descarga, sin caché. */
function enviarExcel(res: Response, archivo: Buffer, nombre: string) {
  res
    .set({
      'Content-Type': TIPO_XLSX,
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Content-Length': String(archivo.length),
      'Cache-Control': 'no-store',
    })
    .send(archivo);
}
