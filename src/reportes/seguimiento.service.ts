import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource } from 'typeorm';
import { FACTURACION } from '../facturas/facturacion.config.js';
import { fechaLima } from '../ordenes-trabajo/dashboard-equipos.service.js';
import { validarPeriodo } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import {
  fechaExcel,
  FORMATO_FECHA,
  FORMATO_MONTO,
  FORMATO_TEXTO,
  generarExcel,
  MAX_FILAS_EXCEL,
} from './excel.js';
import { TIPO_SERVICIO_TEXTO } from './textos.js';

type Periodo = { desde?: string; hasta?: string };

/**
 * Términos de la búsqueda del seguimiento (N° OT, placa, equipo o factura), con los comodines de
 * LIKE escapados. Placas, códigos y N° de factura se guardan en mayúsculas: se comparan sin espacios
 * y la placa y la factura, además, sin guiones ("abc 123" encuentra "ABC-123"). Exportada para probarla.
 */
export function terminosBusqueda(q: string | undefined) {
  const texto = q?.trim();
  if (!texto) return null;
  const escapar = (s: string) => s.replace(/[\\%_]/g, '\\$&');
  return {
    texto: `%${escapar(texto)}%`,
    compacto: `%${escapar(texto.replace(/\s+/g, '').toUpperCase())}%`,
    sinGuion: `%${escapar(texto.replace(/[\s-]+/g, '').toUpperCase())}%`,
  };
}

/** Filtro de estado del seguimiento. */
export enum EstadoSeguimiento {
  TODAS = 'todas',
  /** Sin facturar, no pagados o con la detracción por pagar. */
  PENDIENTES = 'pendientes',
  SIN_FACTURAR = 'sin-facturar',
  POR_COBRAR = 'por-cobrar',
  DETRACCION = 'detraccion',
}

/** Estado de la detracción de la factura del equipo (null si el equipo no está facturado). */
export type EstadoDetraccion = 'no_aplica' | 'pendiente' | 'pagada';

/**
 * Una fila = un equipo atendido (la hoja del Gerente), esté facturado o no. Los datos de la factura
 * y los montos son null mientras el equipo no esté en una factura.
 */
export type FilaSeguimiento = {
  equipoId: string;
  codigoEquipo: string;
  otId: string;
  otCodigo: string;
  empresa: string;
  ruc: string;
  fechaServicio: string;
  tipoUnidad: string;
  placa: string;
  /** Área = tipo de servicio (análisis de la hoja del Gerente, duda B). */
  tipoServicio: string;
  /** "¿Se facturó?": el equipo está en una factura. */
  facturado: boolean;
  facturaId: number | null;
  numeroFactura: string | null;
  fechaFactura: string | null;
  /** Días hasta hoy desde la factura o, si no está facturado, desde el servicio (duda I). */
  dias: number;
  diasDesde: 'factura' | 'servicio';
  moneda: string | null;
  tipoCambio: number | null;
  /** En soles: sin IGV, IGV y total del equipo. */
  sinIgv: number | null;
  igv: number | null;
  total: number | null;
  /** Total con IGV en dólares (solo facturas en USD). */
  totalDolares: number | null;
  /** Parte de la detracción de la factura que corresponde al equipo (en soles). */
  detraccion: number | null;
  pagado: boolean | null;
  estadoDetraccion: EstadoDetraccion | null;
};

/**
 * Seguimiento facturación (hoja del Gerente, `entregable/analisis-vista-gerente.md`): **todos los
 * equipos atendidos** de las OT de Equipos, con su factura si la tienen, montos en soles, días
 * transcurridos, pago y detracción. Periodo por fecha de servicio.
 */
@Injectable()
export class SeguimientoService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private base({ desde, hasta }: Periodo, estado: EstadoSeguimiento, q?: string) {
    validarPeriodo(desde, hasta);
    const qb = this.dataSource
      .createQueryBuilder()
      .from('ot_equipos', 'e')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "e"."otId"')
      .innerJoin('empresas', 'emp', '"emp"."id" = "ot"."empresaId"')
      .leftJoin('factura_items', 'i', '"i"."otEquipoId" = "e"."id"')
      .leftJoin('facturas', 'f', '"f"."id" = "i"."facturaId"')
      .where('"ot"."tipo" = :tipo', { tipo: TipoOt.EQUIPOS });
    if (desde) qb.andWhere('"e"."fechaServicio" >= :desde', { desde });
    if (hasta) qb.andWhere('"e"."fechaServicio" <= :hasta', { hasta });

    const sinFacturar = '"f"."id" IS NULL';
    const porCobrar = '("f"."id" IS NOT NULL AND NOT "f"."pagado")';
    const detraccionPendiente = '("f"."aplicaDetraccion" AND NOT "f"."detraccionPagada")';
    if (estado === EstadoSeguimiento.SIN_FACTURAR) qb.andWhere(sinFacturar);
    if (estado === EstadoSeguimiento.POR_COBRAR) qb.andWhere(porCobrar);
    if (estado === EstadoSeguimiento.DETRACCION) qb.andWhere(detraccionPendiente);
    if (estado === EstadoSeguimiento.PENDIENTES) {
      qb.andWhere(`(${sinFacturar} OR ${porCobrar} OR ${detraccionPendiente})`);
    }
    const t = terminosBusqueda(q);
    if (t) {
      qb.andWhere(
        new Brackets((w) => {
          w.where(`REPLACE("e"."placa", '-', '') ILIKE :sinGuion`, { sinGuion: t.sinGuion })
            // El código del equipo empieza con el N° OT: cubre "000002", "OM-11-2026-000002" y "...-000002-1"
            .orWhere('"e"."codigo" ILIKE :compacto', { compacto: t.compacto })
            .orWhere(`REPLACE("f"."numero", '-', '') ILIKE :facturaSinGuion`, { facturaSinGuion: t.sinGuion })
            .orWhere('"e"."tipoUnidad" ILIKE :texto', { texto: t.texto });
        }),
      );
    }

    // Céntimos por ítem, como RF-37: monto, IGV del ítem, total en la moneda y total en soles
    const montoC = 'ROUND("i"."monto" * 100)';
    const igvC = `ROUND("i"."monto" * ${FACTURACION.igvPorcentaje})`;
    const tc = 'COALESCE("f"."tipoCambio", 1)';
    const totalSolesC = `ROUND((${montoC} + ${igvC}) * ${tc})`;
    // Parte de la detracción (en soles) del equipo: proporcional a su total en la factura
    const detraccionC = `ROUND("f"."montoDetraccion" * (${montoC} + ${igvC}) / NULLIF("f"."total", 0))`;
    return { qb, montoC, igvC, tc, totalSolesC, detraccionC, sinFacturar, porCobrar, detraccionPendiente };
  }

  /**
   * Página de filas (del servicio más antiguo al más reciente) y totales. La búsqueda `q` filtra
   * las filas; las tarjetas (`totales`) siguen siendo las del periodo y el estado.
   */
  async listar(periodo: Periodo, estado: EstadoSeguimiento, page = 1, limit = 50, hoy = fechaLima(), q?: string) {
    const b = this.base(periodo, estado);
    const conBusqueda = terminosBusqueda(q) ? this.base(periodo, estado, q) : b;
    const t = await b.qb
      .clone()
      .select('COUNT(*)::int', 'equipos')
      .addSelect(`(COUNT(*) FILTER (WHERE ${b.sinFacturar}))::int`, 'sinFacturar')
      .addSelect('COUNT(DISTINCT "f"."id")::int', 'facturas')
      .addSelect(`COALESCE(SUM(${b.totalSolesC}), 0)::bigint`, 'total')
      .addSelect(`COALESCE(SUM(${b.totalSolesC}) FILTER (WHERE ${b.porCobrar}), 0)::bigint`, 'porCobrar')
      .addSelect(`COALESCE(SUM(${b.detraccionC}) FILTER (WHERE ${b.detraccionPendiente}), 0)::bigint`, 'detraccionPendiente')
      .addSelect(`(COUNT(DISTINCT "f"."id") FILTER (WHERE ${b.detraccionPendiente}))::int`, 'facturasDetraccionPendiente')
      .getRawOne<{
        equipos: number;
        sinFacturar: number;
        facturas: number;
        total: string;
        porCobrar: string;
        detraccionPendiente: string;
        facturasDetraccionPendiente: number;
      }>();
    const total =
      conBusqueda === b
        ? (t?.equipos ?? 0)
        : ((await conBusqueda.qb.clone().select('COUNT(*)::int', 'n').getRawOne<{ n: number }>())?.n ?? 0);
    const filas = await this.filas(conBusqueda).offset((page - 1) * limit).limit(limit).getRawMany<FilaRaw>();
    return {
      periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
      estado,
      q: q?.trim() || null,
      data: filas.map((r) => aFila(r, hoy)),
      total,
      page,
      limit,
      totales: {
        equipos: t?.equipos ?? 0,
        sinFacturar: t?.sinFacturar ?? 0,
        facturas: t?.facturas ?? 0,
        /** Total facturado (con IGV, en soles) de los equipos de la lista. */
        total: Number(t?.total ?? 0) / 100,
        porCobrar: Number(t?.porCobrar ?? 0) / 100,
        detraccionPendiente: Number(t?.detraccionPendiente ?? 0) / 100,
        facturasDetraccionPendiente: t?.facturasDetraccionPendiente ?? 0,
      },
    };
  }

  /** Excel con todas las filas del periodo, el estado y la búsqueda. */
  async excel(periodo: Periodo, estado: EstadoSeguimiento, ahora = new Date(), q?: string) {
    const filas = await this.filas(this.base(periodo, estado, q))
      .limit(MAX_FILAS_EXCEL + 1)
      .getRawMany<FilaRaw>();
    const recortado = filas.length > MAX_FILAS_EXCEL;
    if (recortado) filas.length = MAX_FILAS_EXCEL;
    return generarExcelSeguimiento(filas.map((r) => aFila(r, fechaLima(ahora))), periodo, ahora, recortado);
  }

  private filas(b: ReturnType<SeguimientoService['base']>) {
    return b.qb
      .clone()
      .select('"e"."id"', 'equipoId')
      .addSelect('"e"."codigo"', 'codigoEquipo')
      .addSelect('"ot"."id"', 'otId')
      .addSelect('"ot"."codigo"', 'otCodigo')
      .addSelect('"emp"."razonSocial"', 'empresa')
      .addSelect('"emp"."ruc"', 'ruc')
      .addSelect('"e"."fechaServicio"::text', 'fechaServicio')
      .addSelect('"e"."tipoUnidad"', 'tipoUnidad')
      .addSelect('"e"."placa"', 'placa')
      .addSelect('"e"."tipoServicio"', 'tipoServicio')
      .addSelect('"f"."id"', 'facturaId')
      .addSelect('"f"."numero"', 'numeroFactura')
      .addSelect('"f"."fecha"::text', 'fechaFactura')
      .addSelect('"f"."moneda"', 'moneda')
      .addSelect('"f"."tipoCambio"', 'tipoCambio')
      .addSelect('"f"."pagado"', 'pagado')
      .addSelect('"f"."aplicaDetraccion"', 'aplicaDetraccion')
      .addSelect('"f"."detraccionPagada"', 'detraccionPagada')
      .addSelect(`${b.montoC}::bigint`, 'montoC')
      .addSelect(`${b.igvC}::bigint`, 'igvC')
      .addSelect(`${b.totalSolesC}::bigint`, 'totalSolesC')
      .addSelect(`ROUND(${b.montoC} * ${b.tc})::bigint`, 'sinIgvSolesC')
      .addSelect(`${b.detraccionC}::bigint`, 'detraccionC')
      // Como la hoja: del servicio más antiguo al más reciente
      .orderBy('"e"."fechaServicio"', 'ASC')
      .addOrderBy('"ot"."numero"', 'ASC')
      .addOrderBy('"e"."item"', 'ASC');
  }
}

/** Lo que devuelve la consulta: datos de la factura null si el equipo no está facturado. */
export type FilaRaw = Pick<
  FilaSeguimiento,
  | 'equipoId'
  | 'codigoEquipo'
  | 'otId'
  | 'otCodigo'
  | 'empresa'
  | 'ruc'
  | 'fechaServicio'
  | 'tipoUnidad'
  | 'placa'
  | 'tipoServicio'
  | 'facturaId'
  | 'numeroFactura'
  | 'fechaFactura'
  | 'moneda'
  | 'pagado'
> & {
  tipoCambio: string | null;
  aplicaDetraccion: boolean | null;
  detraccionPagada: boolean | null;
  montoC: string | null;
  igvC: string | null;
  totalSolesC: string | null;
  sinIgvSolesC: string | null;
  detraccionC: string | null;
};

/** Días entre dos fechas AAAA-MM-DD (sin zona horaria). */
export const diasEntreFechas = (desde: string, hasta: string) =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);

const centimos = (v: string | null) => (v === null ? null : Number(v) / 100);

/** Convierte una fila de la consulta en la fila del seguimiento. Exportada para probarla. */
export function aFila(r: FilaRaw, hoy: string): FilaSeguimiento {
  const facturado = r.facturaId !== null;
  const base = {
    equipoId: r.equipoId,
    codigoEquipo: r.codigoEquipo,
    otId: r.otId,
    otCodigo: r.otCodigo,
    empresa: r.empresa,
    ruc: r.ruc,
    fechaServicio: r.fechaServicio,
    tipoUnidad: r.tipoUnidad,
    placa: r.placa,
    tipoServicio: r.tipoServicio,
  };
  if (!facturado || r.fechaFactura === null) {
    return {
      ...base,
      facturado: false,
      facturaId: null,
      numeroFactura: null,
      fechaFactura: null,
      dias: diasEntreFechas(r.fechaServicio, hoy),
      diasDesde: 'servicio',
      moneda: null,
      tipoCambio: null,
      sinIgv: null,
      igv: null,
      total: null,
      totalDolares: null,
      detraccion: null,
      pagado: null,
      estadoDetraccion: null,
    };
  }
  const total = Number(r.totalSolesC);
  const sinIgv = Number(r.sinIgvSolesC);
  return {
    ...base,
    facturado: true,
    facturaId: r.facturaId,
    numeroFactura: r.numeroFactura,
    fechaFactura: r.fechaFactura,
    dias: diasEntreFechas(r.fechaFactura, hoy),
    diasDesde: 'factura',
    moneda: r.moneda,
    tipoCambio: r.tipoCambio === null ? null : Number(r.tipoCambio),
    sinIgv: sinIgv / 100,
    igv: (total - sinIgv) / 100,
    total: total / 100,
    totalDolares: r.moneda === 'USD' ? (Number(r.montoC) + Number(r.igvC)) / 100 : null,
    detraccion: r.aplicaDetraccion ? centimos(r.detraccionC) : null,
    pagado: Boolean(r.pagado),
    estadoDetraccion: !r.aplicaDetraccion ? 'no_aplica' : r.detraccionPagada ? 'pagada' : 'pendiente',
  };
}

const siNo = (v: boolean | null) => (v === null ? null : v ? 'Sí' : 'No');
const textoDetraccion: Record<EstadoDetraccion, string> = {
  no_aplica: 'No aplica',
  pendiente: 'Falta pagar',
  pagada: 'Pagada',
};

/**
 * Excel del seguimiento con las columnas de la hoja del Gerente, en su orden (sin SOCIO, pendiente
 * de la duda A) y, al final, RUC, N° OT y código de equipo.
 */
export function generarExcelSeguimiento(filas: FilaSeguimiento[], periodo: Periodo, ahora: Date, recortado = false) {
  const suma = (valor: (f: FilaSeguimiento) => number | null) =>
    filas.reduce((s, f) => s + Math.round((valor(f) ?? 0) * 100), 0) / 100;
  const sinFacturar = filas.filter((f) => !f.facturado).length;
  return generarExcel<FilaSeguimiento>({
    titulo: 'Seguimiento facturación',
    periodo,
    ahora,
    recortado,
    filas,
    columnas: [
      { clave: 'empresa', titulo: 'Empresa', ancho: 34, valor: (f) => f.empresa },
      { clave: 'fechaServicio', titulo: 'F. servicio', ancho: 12, valor: (f) => fechaExcel(f.fechaServicio), formato: FORMATO_FECHA },
      { clave: 'tipoUnidad', titulo: 'Tipo unidad', ancho: 22, valor: (f) => f.tipoUnidad },
      { clave: 'placa', titulo: 'Placa', ancho: 12, valor: (f) => f.placa },
      {
        clave: 'fechaFactura',
        titulo: 'F. facturación',
        ancho: 12,
        valor: (f) => (f.fechaFactura ? fechaExcel(f.fechaFactura) : null),
        formato: FORMATO_FECHA,
      },
      { clave: 'area', titulo: 'Área', ancho: 22, valor: (f) => TIPO_SERVICIO_TEXTO[f.tipoServicio] ?? f.tipoServicio },
      { clave: 'numeroFactura', titulo: 'N° factura', ancho: 15, valor: (f) => f.numeroFactura ?? null },
      { clave: 'dias', titulo: 'Días transc.', ancho: 9, valor: (f) => f.dias },
      { clave: 'sinIgv', titulo: 'S/ sin IGV', ancho: 13, valor: (f) => f.sinIgv ?? null, formato: FORMATO_MONTO },
      { clave: 'total', titulo: 'S/ + IGV', ancho: 13, valor: (f) => f.total ?? null, formato: FORMATO_MONTO },
      { clave: 'igv', titulo: 'IGV a pagar', ancho: 12, valor: (f) => f.igv ?? null, formato: FORMATO_MONTO },
      { clave: 'detraccion', titulo: 'Detracción', ancho: 12, valor: (f) => f.detraccion ?? null, formato: FORMATO_MONTO },
      { clave: 'facturado', titulo: '¿Se facturó?', ancho: 10, valor: (f) => siNo(f.facturado) },
      { clave: 'pagado', titulo: '¿Ya pagó?', ancho: 9, valor: (f) => siNo(f.pagado) },
      {
        clave: 'estadoDetraccion',
        titulo: 'Pago detracción',
        ancho: 13,
        valor: (f) => (f.estadoDetraccion ? textoDetraccion[f.estadoDetraccion] : null),
      },
      { clave: 'totalDolares', titulo: 'En dólares', ancho: 12, valor: (f) => f.totalDolares ?? null, formato: FORMATO_MONTO },
      { clave: 'ruc', titulo: 'RUC', ancho: 13, valor: (f) => f.ruc, formato: FORMATO_TEXTO },
      { clave: 'otCodigo', titulo: 'N° OT', ancho: 20, valor: (f) => f.otCodigo },
      { clave: 'codigoEquipo', titulo: 'Código de equipo', ancho: 22, valor: (f) => f.codigoEquipo },
    ],
    totales: {
      columnaEtiqueta: 'empresa',
      etiqueta: `Total: ${filas.length} ${filas.length === 1 ? 'equipo' : 'equipos'}${sinFacturar ? ` (${sinFacturar} sin facturar)` : ''}`,
      valores: {
        sinIgv: suma((f) => f.sinIgv),
        total: suma((f) => f.total),
        igv: suma((f) => f.igv),
        detraccion: suma((f) => f.detraccion),
      },
    },
  });
}
