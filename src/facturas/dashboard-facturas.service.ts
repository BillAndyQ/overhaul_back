import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { Moneda } from './calculo-factura.js';

/**
 * Montos de la factura `f` en soles, en céntimos (RN-09: las facturas en USD usan su propio tipo de
 * cambio). El total se redondea igual que `calcularTotales` (totalSoles) y el IGV es la diferencia,
 * así subtotal + IGV = total también en soles.
 */
const totalSoles = `ROUND("f"."total" * COALESCE("f"."tipoCambio", 1) * 100)`;
const subtotalSoles = `ROUND("f"."subtotal" * COALESCE("f"."tipoCambio", 1) * 100)`;

/** Montos en céntimos: `bigint` llega como texto. */
type FilaResumen = {
  cantidad: number;
  cantidadDolares: number;
  subtotal: string;
  total: string;
  cobradas: number;
  montoCobrado: string;
  conDetraccion: number;
  montoDetraccion: string;
  detraccionesPagadas: number;
  montoDetraccionPagada: string;
};

/** Dashboard de Facturación (sección 3.6.1, RF-DF-XX). */
@Injectable()
export class DashboardFacturasService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * RF-DF-02: facturas del periodo por **fecha de factura** (extremos inclusivos) y, opcional, por
   * tipo de OT. Cuentan todas las facturas registradas (pregunta 37).
   */
  private facturasDelPeriodo(desde?: string, hasta?: string, tipo?: TipoOt) {
    const qb = this.dataSource.createQueryBuilder().from('facturas', 'f');
    if (tipo) {
      qb.innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"').andWhere('"ot"."tipo" = :tipo', { tipo });
    }
    if (desde) qb.andWhere('"f"."fecha" >= :desde', { desde });
    if (hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta });
    return qb;
  }

  /**
   * Indicadores del periodo. Sin `desde` ni `hasta` se consideran todas las facturas.
   * - RF-DF-01: cantidad de facturas, subtotal, IGV y total, todo en soles.
   * - RF-DF-03: cobranza: facturas pagadas (cobradas) y no pagadas (por cobrar), por su total en soles.
   * - RF-DF-04: detracciones: facturas con detracción y su monto (ya en soles), pagado y pendiente.
   */
  async resumen({ desde, hasta, tipo }: { desde?: string; hasta?: string; tipo?: TipoOt } = {}) {
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('La fecha "desde" no puede ser posterior a "hasta"');
    }

    const fila = await this.facturasDelPeriodo(desde, hasta, tipo)
      .select('COUNT(*)::int', 'cantidad')
      .addSelect(`(COUNT(*) FILTER (WHERE "f"."moneda" = '${Moneda.USD}'))::int`, 'cantidadDolares')
      .addSelect(`COALESCE(SUM(${subtotalSoles}), 0)::bigint`, 'subtotal')
      .addSelect(`COALESCE(SUM(${totalSoles}), 0)::bigint`, 'total')
      // RF-DF-03
      .addSelect(`(COUNT(*) FILTER (WHERE "f"."pagado"))::int`, 'cobradas')
      .addSelect(`COALESCE(SUM(${totalSoles}) FILTER (WHERE "f"."pagado"), 0)::bigint`, 'montoCobrado')
      // RF-DF-04 (montoDetraccion ya está en soles)
      .addSelect(`(COUNT(*) FILTER (WHERE "f"."aplicaDetraccion"))::int`, 'conDetraccion')
      .addSelect(
        `COALESCE(SUM(ROUND("f"."montoDetraccion" * 100)) FILTER (WHERE "f"."aplicaDetraccion"), 0)::bigint`,
        'montoDetraccion',
      )
      .addSelect(`(COUNT(*) FILTER (WHERE "f"."aplicaDetraccion" AND "f"."detraccionPagada"))::int`, 'detraccionesPagadas')
      .addSelect(
        `COALESCE(SUM(ROUND("f"."montoDetraccion" * 100)) FILTER (WHERE "f"."aplicaDetraccion" AND "f"."detraccionPagada"), 0)::bigint`,
        'montoDetraccionPagada',
      )
      .getRawOne<FilaResumen>();

    // bigint llega como texto; en céntimos cabe de sobra en un número de JavaScript
    const subtotal = Number(fila?.subtotal ?? 0);
    const total = Number(fila?.total ?? 0);
    const cantidad = fila?.cantidad ?? 0;
    const cobradas = fila?.cobradas ?? 0;
    const montoCobrado = Number(fila?.montoCobrado ?? 0);
    const conDetraccion = fila?.conDetraccion ?? 0;
    const montoDetraccion = Number(fila?.montoDetraccion ?? 0);
    const detraccionesPagadas = fila?.detraccionesPagadas ?? 0;
    const montoDetraccionPagada = Number(fila?.montoDetraccionPagada ?? 0);
    return {
      periodo: { desde: desde ?? null, hasta: hasta ?? null },
      tipo: tipo ?? null,
      resumen: {
        cantidad,
        /** Cuántas de ellas son en dólares (convertidas con su tipo de cambio). */
        cantidadDolares: fila?.cantidadDolares ?? 0,
        subtotal: subtotal / 100,
        igv: (total - subtotal) / 100,
        total: total / 100,
      },
      cobranza: {
        cobrado: { cantidad: cobradas, monto: montoCobrado / 100 },
        porCobrar: { cantidad: cantidad - cobradas, monto: (total - montoCobrado) / 100 },
      },
      detraccion: {
        cantidad: conDetraccion,
        monto: montoDetraccion / 100,
        pagada: { cantidad: detraccionesPagadas, monto: montoDetraccionPagada / 100 },
        pendiente: {
          cantidad: conDetraccion - detraccionesPagadas,
          monto: (montoDetraccion - montoDetraccionPagada) / 100,
        },
      },
      generadoEn: new Date().toISOString(),
    };
  }
}
