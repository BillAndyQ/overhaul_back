import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { fechaLima } from '../ordenes-trabajo/dashboard-equipos.service.js';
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
   * - RF-DF-05: facturado y cobrado por mes de la factura.
   */
  async resumen({ desde, hasta, tipo }: { desde?: string; hasta?: string; tipo?: TipoOt } = {}, hoy = fechaLima()) {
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
      porMes: await this.porMes(desde, hasta, tipo, hoy),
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

  /**
   * RF-DF-05: total facturado y cobrado (facturas pagadas) por **mes de la factura**, en soles; un
   * punto por mes del periodo, los meses sin facturas en 0. Mientras no exista la fecha de pago
   * (pregunta 39), "cobrado" es lo facturado ese mes que ya está pagado.
   * Extremos abiertos: desde el mes de la primera factura / hasta el mes actual (o el de la última
   * factura, si es posterior).
   */
  private async porMes(desde: string | undefined, hasta: string | undefined, tipo: TipoOt | undefined, hoy: string) {
    let inicio = desde?.slice(0, 7);
    let fin = hasta?.slice(0, 7);
    if (!inicio || !fin) {
      const extremos = await this.facturasDelPeriodo(desde, hasta, tipo)
        .select(`to_char(MIN("f"."fecha"), 'YYYY-MM')`, 'primero')
        .addSelect(`to_char(MAX("f"."fecha"), 'YYYY-MM')`, 'ultimo')
        .getRawOne<{ primero: string | null; ultimo: string | null }>();
      const mesHoy = hoy.slice(0, 7);
      if (!fin) fin = extremos?.ultimo && extremos.ultimo > mesHoy ? extremos.ultimo : mesHoy;
      if (!inicio) inicio = extremos?.primero ?? (fin < mesHoy ? fin : mesHoy);
    }
    if (fin < inicio) fin = inicio;

    const meses = mesesEntre(inicio, fin);
    if (meses.length > MAX_MESES_GRAFICO) {
      throw new BadRequestException(
        `El periodo es demasiado largo para el gráfico por mes (máximo ${MAX_MESES_GRAFICO} meses). Elija un rango menor.`,
      );
    }

    const filas = await this.facturasDelPeriodo(desde, hasta, tipo)
      .select(`to_char("f"."fecha", 'YYYY-MM')`, 'mes')
      .addSelect(`COALESCE(SUM(${totalSoles}), 0)::bigint`, 'facturado')
      .addSelect(`COALESCE(SUM(${totalSoles}) FILTER (WHERE "f"."pagado"), 0)::bigint`, 'cobrado')
      .groupBy('1')
      .getRawMany<{ mes: string; facturado: string; cobrado: string }>();
    const porMes = new Map(filas.map((f) => [f.mes, f]));

    return meses.map((mes) => ({
      mes,
      facturado: Number(porMes.get(mes)?.facturado ?? 0) / 100,
      cobrado: Number(porMes.get(mes)?.cobrado ?? 0) / 100,
    }));
  }
}

/** 20 años de meses: más que eso no se lee en un gráfico por mes. */
export const MAX_MESES_GRAFICO = 240;

/** Todos los meses AAAA-MM entre dos meses, ambos incluidos. */
export function mesesEntre(inicio: string, fin: string) {
  const meses: string[] = [];
  let [a, m] = inicio.split('-').map(Number);
  const [af, mf] = fin.split('-').map(Number);
  while ((a < af || (a === af && m <= mf)) && meses.length <= MAX_MESES_GRAFICO) {
    meses.push(`${a}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return meses;
}
