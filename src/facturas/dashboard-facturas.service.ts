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
      .getRawOne<{ cantidad: number; cantidadDolares: number; subtotal: string; total: string }>();

    // bigint llega como texto; en céntimos cabe de sobra en un número de JavaScript
    const subtotal = Number(fila?.subtotal ?? 0);
    const total = Number(fila?.total ?? 0);
    return {
      periodo: { desde: desde ?? null, hasta: hasta ?? null },
      tipo: tipo ?? null,
      resumen: {
        cantidad: fila?.cantidad ?? 0,
        /** Cuántas de ellas son en dólares (convertidas con su tipo de cambio). */
        cantidadDolares: fila?.cantidadDolares ?? 0,
        subtotal: subtotal / 100,
        igv: (total - subtotal) / 100,
        total: total / 100,
      },
      generadoEn: new Date().toISOString(),
    };
  }
}
