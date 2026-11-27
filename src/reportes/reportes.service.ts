import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { FACTURACION } from '../facturas/facturacion.config.js';
import { validarPeriodo } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { TIPO_SERVICIO_TEXTO, textoPeriodo } from './textos.js';

type Periodo = { desde?: string; hasta?: string };

/** Fila del reporte RF-37: un equipo facturado. Montos en la moneda de la factura salvo `totalSoles`. */
export type EquipoFacturado = {
  fecha: string;
  facturaId: number;
  numeroFactura: string;
  moneda: string;
  tipoCambio: number | null;
  otId: string;
  otCodigo: string;
  codigoEquipo: string;
  placa: string;
  tipoServicio: string;
  certificadora: string;
  empresa: string;
  ruc: string;
  /** Sin IGV (el monto del detalle de la factura). */
  monto: number;
  igv: number;
  total: number;
  totalSoles: number;
  pagado: boolean;
};

/** Máximo de filas en un Excel (un año de facturación cabe de sobra). */
export const MAX_FILAS_EXCEL = 50_000;

/** Reportes con exportación a Excel (sección 3.10). */
@Injectable()
export class ReportesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * RF-37: equipos facturados, por **fecha de factura** (extremos inclusivos). Cada equipo trae su
   * monto sin IGV, su IGV (18% del monto, por ítem), el total y el total en soles (RN-09: las facturas
   * en USD con su propio tipo de cambio). Se calcula en céntimos.
   */
  private equiposFacturadosQuery({ desde, hasta }: Periodo) {
    validarPeriodo(desde, hasta);
    const pct = FACTURACION.igvPorcentaje;
    const qb = this.dataSource
      .createQueryBuilder()
      .from('factura_items', 'i')
      .innerJoin('facturas', 'f', '"f"."id" = "i"."facturaId"')
      .innerJoin('ot_equipos', 'e', '"e"."id" = "i"."otEquipoId"')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"')
      .innerJoin('empresas', 'emp', '"emp"."id" = "ot"."empresaId"')
      .where('"i"."otEquipoId" IS NOT NULL');
    if (desde) qb.andWhere('"f"."fecha" >= :desde', { desde });
    if (hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta });
    // Céntimos: monto, IGV redondeado por ítem, total y total en soles
    const montoC = `ROUND("i"."monto" * 100)`;
    const igvC = `ROUND("i"."monto" * ${pct})`;
    const totalSolesC = `ROUND((${montoC} + ${igvC}) * COALESCE("f"."tipoCambio", 1))`;
    return { qb, montoC, igvC, totalSolesC };
  }

  /** RF-37 en pantalla: página de filas y totales del periodo (en soles). */
  async equiposFacturados(periodo: Periodo, page = 1, limit = 50) {
    const { qb, montoC, igvC, totalSolesC } = this.equiposFacturadosQuery(periodo);

    const totales = await qb
      .clone()
      .select('COUNT(*)::int', 'equipos')
      .addSelect('COUNT(DISTINCT "f"."id")::int', 'facturas')
      .addSelect(`COALESCE(SUM(ROUND(${montoC} * COALESCE("f"."tipoCambio", 1))), 0)::bigint`, 'montoSoles')
      .addSelect(`COALESCE(SUM(${totalSolesC}), 0)::bigint`, 'totalSoles')
      .getRawOne<{ equipos: number; facturas: number; montoSoles: string; totalSoles: string }>();

    const data = await this.filas(qb, montoC, igvC, totalSolesC)
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<FilaRaw>();

    const montoSoles = Number(totales?.montoSoles ?? 0);
    const totalSoles = Number(totales?.totalSoles ?? 0);
    return {
      periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
      data: data.map(aFila),
      total: totales?.equipos ?? 0,
      page,
      limit,
      totales: {
        equipos: totales?.equipos ?? 0,
        facturas: totales?.facturas ?? 0,
        /** En soles: sin IGV, IGV y total. */
        monto: montoSoles / 100,
        igv: (totalSoles - montoSoles) / 100,
        total: totalSoles / 100,
      },
    };
  }

  /** RF-37 exportado a Excel: todas las filas del periodo, con encabezado, formato y totales. */
  async equiposFacturadosExcel(periodo: Periodo, ahora = new Date()) {
    const { qb, montoC, igvC, totalSolesC } = this.equiposFacturadosQuery(periodo);
    const filas = (
      await this.filas(qb, montoC, igvC, totalSolesC)
        .limit(MAX_FILAS_EXCEL + 1)
        .getRawMany<FilaRaw>()
    ).map(aFila);
    const recortado = filas.length > MAX_FILAS_EXCEL;
    if (recortado) filas.length = MAX_FILAS_EXCEL;
    return generarExcelEquipos(filas, periodo, ahora, recortado);
  }

  private filas(
    qb: ReturnType<ReportesService['equiposFacturadosQuery']>['qb'],
    montoC: string,
    igvC: string,
    totalSolesC: string,
  ) {
    return qb
      .clone()
      .select('"f"."fecha"::text', 'fecha')
      .addSelect('"f"."id"', 'facturaId')
      .addSelect('"f"."numero"', 'numeroFactura')
      .addSelect('"f"."moneda"', 'moneda')
      .addSelect('"f"."tipoCambio"', 'tipoCambio')
      .addSelect('"f"."pagado"', 'pagado')
      .addSelect('"ot"."id"', 'otId')
      .addSelect('"ot"."codigo"', 'otCodigo')
      .addSelect('"e"."codigo"', 'codigoEquipo')
      .addSelect('"e"."placa"', 'placa')
      .addSelect('"e"."tipoServicio"', 'tipoServicio')
      .addSelect('"e"."certificadora"', 'certificadora')
      .addSelect('"emp"."razonSocial"', 'empresa')
      .addSelect('"emp"."ruc"', 'ruc')
      .addSelect(`${montoC}::bigint`, 'montoC')
      .addSelect(`${igvC}::bigint`, 'igvC')
      .addSelect(`${totalSolesC}::bigint`, 'totalSolesC')
      .orderBy('"f"."fecha"', 'ASC')
      .addOrderBy('"f"."numero"', 'ASC')
      .addOrderBy('"e"."item"', 'ASC');
  }
}

type FilaRaw = Omit<EquipoFacturado, 'monto' | 'igv' | 'total' | 'totalSoles' | 'tipoCambio'> & {
  tipoCambio: string | null;
  montoC: string;
  igvC: string;
  totalSolesC: string;
};

function aFila(r: FilaRaw): EquipoFacturado {
  const monto = Number(r.montoC);
  const igv = Number(r.igvC);
  return {
    fecha: r.fecha,
    facturaId: r.facturaId,
    numeroFactura: r.numeroFactura,
    moneda: r.moneda,
    tipoCambio: r.tipoCambio === null ? null : Number(r.tipoCambio),
    otId: r.otId,
    otCodigo: r.otCodigo,
    codigoEquipo: r.codigoEquipo,
    placa: r.placa,
    tipoServicio: r.tipoServicio,
    certificadora: r.certificadora,
    empresa: r.empresa,
    ruc: r.ruc,
    monto: monto / 100,
    igv: igv / 100,
    total: (monto + igv) / 100,
    totalSoles: Number(r.totalSolesC) / 100,
    pagado: r.pagado,
  };
}

/** "2026-11-27" → fecha de Excel (sin hora ni zona). */
const fechaExcel = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};

const FORMATO_MONTO = '#,##0.00';

/** Arma el .xlsx del RF-37. Exportada para probarla sin base de datos. */
export async function generarExcelEquipos(
  filas: EquipoFacturado[],
  periodo: Periodo,
  ahora: Date,
  recortado = false,
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'OVERSITE';
  libro.created = ahora;
  const hoja = libro.addWorksheet('Equipos facturados', { views: [{ state: 'frozen', ySplit: 4 }] });

  hoja.columns = [
    { key: 'fecha', width: 12 },
    { key: 'numeroFactura', width: 16 },
    { key: 'otCodigo', width: 20 },
    { key: 'codigoEquipo', width: 22 },
    { key: 'placa', width: 12 },
    { key: 'tipoServicio', width: 22 },
    { key: 'certificadora', width: 14 },
    { key: 'empresa', width: 40 },
    { key: 'ruc', width: 13 },
    { key: 'moneda', width: 8 },
    { key: 'tipoCambio', width: 10 },
    { key: 'monto', width: 14 },
    { key: 'igv', width: 12 },
    { key: 'total', width: 14 },
    { key: 'totalSoles', width: 16 },
    { key: 'pagado', width: 9 },
  ];

  // Encabezado del reporte
  hoja.getCell('A1').value = 'Equipos facturados';
  hoja.getCell('A1').font = { bold: true, size: 14 };
  hoja.getCell('A2').value =
    `Periodo (fecha de factura): ${textoPeriodo(periodo.desde, periodo.hasta)} · Generado: ${ahora.toLocaleString('es-PE', { timeZone: 'America/Lima' })}` +
    (recortado ? ` · Se muestran las primeras ${MAX_FILAS_EXCEL.toLocaleString('es-PE')} filas` : '');
  hoja.getCell('A2').font = { color: { argb: 'FF52525B' } };

  const titulos = [
    'Fecha factura',
    'N° factura',
    'N° OT',
    'Código de equipo',
    'Placa',
    'Tipo de servicio',
    'Certificadora',
    'Empresa',
    'RUC',
    'Moneda',
    'Tipo de cambio',
    'Monto sin IGV',
    `IGV (${FACTURACION.igvPorcentaje}%)`,
    'Total',
    'Total en soles',
    'Pagado',
  ];
  const encabezado = hoja.getRow(4);
  encabezado.values = titulos;
  encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  encabezado.alignment = { vertical: 'middle', wrapText: true };
  encabezado.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } };
  });

  for (const f of filas) {
    hoja.addRow({
      ...f,
      fecha: fechaExcel(f.fecha),
      tipoServicio: TIPO_SERVICIO_TEXTO[f.tipoServicio] ?? f.tipoServicio,
      tipoCambio: f.tipoCambio ?? '',
      pagado: f.pagado ? 'Sí' : 'No',
    });
  }

  // Totales en soles (las monedas no se suman entre sí)
  const totalSoles = filas.reduce((s, f) => s + Math.round(f.totalSoles * 100), 0) / 100;
  const filaTotal = hoja.addRow({
    empresa: `Total: ${filas.length} ${filas.length === 1 ? 'equipo' : 'equipos'}`,
    totalSoles,
  });
  filaTotal.font = { bold: true };

  hoja.getColumn('fecha').numFmt = 'dd/mm/yyyy';
  for (const clave of ['monto', 'igv', 'total', 'totalSoles']) hoja.getColumn(clave).numFmt = FORMATO_MONTO;
  hoja.getColumn('tipoCambio').numFmt = '0.0000';
  hoja.getColumn('ruc').numFmt = '@';
  if (filas.length) {
    hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + filas.length, column: titulos.length } };
  }

  return Buffer.from(await libro.xlsx.writeBuffer());
}
