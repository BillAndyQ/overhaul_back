import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../common/trim.transform.js';
import { ListarOtPeriodoDto } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { Permiso } from '../permisos/permiso.decorator.js';
import { EstadoSeguimiento, SeguimientoService } from './seguimiento.service.js';
import { nombreArchivo } from './textos.js';

/** ?desde&hasta (fecha de servicio) &estado &q (N° OT, placa, equipo o factura) &page &limit */
export class SeguimientoDto extends ListarOtPeriodoDto {
  @IsOptional()
  @IsEnum(EstadoSeguimiento, { message: 'El estado debe ser "todas", "pendientes", "sin-facturar", "por-cobrar" o "detraccion"' })
  estado: EstadoSeguimiento = EstadoSeguimiento.TODAS;

  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50, { message: 'La búsqueda no puede tener más de 50 caracteres' })
  q?: string;
}

/** Seguimiento facturación (hoja del Gerente). Permiso propio: `seguimiento_factura` (hoy, el Contador). */
@Controller('seguimiento-facturacion')
export class SeguimientoController {
  constructor(private readonly service: SeguimientoService) {}

  @Permiso('seguimiento_factura', 'ver')
  @Get()
  listar(@Query() { desde, hasta, estado, q, page, limit }: SeguimientoDto) {
    return this.service.listar({ desde, hasta }, estado, page, limit, undefined, q);
  }

  @Permiso('seguimiento_factura', 'ver')
  @Get('excel')
  async excel(@Query() { desde, hasta, estado, q }: SeguimientoDto, @Res() res: Response) {
    const archivo = await this.service.excel({ desde, hasta }, estado, undefined, q);
    const base = estado === EstadoSeguimiento.TODAS ? 'seguimiento-facturacion' : `seguimiento-facturacion-${estado}`;
    res
      .set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombreArchivo(base, desde, hasta)}"`,
        'Content-Length': String(archivo.length),
        'Cache-Control': 'no-store',
      })
      .send(archivo);
  }
}
