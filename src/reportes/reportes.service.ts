import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { FACTURACION } from '../facturas/facturacion.config.js';
import { validarPeriodo } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import {
  type ColumnaExcel,
  fechaExcel,
  FORMATO_FECHA,
  FORMATO_MONTO,
  FORMATO_TEXTO,
  FORMATO_TIPO_CAMBIO,
  generarExcel,
  MAX_FILAS_EXCEL,
  sumar,
} from './excel.js';
import { TIPO_SERVICIO_TEXTO } from './textos.js';

export { MAX_FILAS_EXCEL } from './excel.js';

type Periodo = { desde?: string; hasta?: string };

/** Datos de la factura y montos de un ítem facturado (común a RF-37 y RF-38). */
type ItemFacturado = {
  fecha: string;
  facturaId: number;
  numeroFactura: string;
  moneda: string;
  tipoCambio: number | null;
  otId: string;
  otCodigo: string;
  empresa: string;
  ruc: string;
  /** Sin IGV (el monto del detalle de la factura), en la moneda de la factura. */
  monto: number;
  igv: number;
  total: number;
  totalSoles: number;
  pagado: boolean;
};

/** Fila del reporte RF-37: un equipo facturado. */
export type EquipoFacturado = ItemFacturado & {
  codigoEquipo: string;
  placa: string;
  tipoServicio: string;
  certificadora: string;
};

/** Fila del reporte RF-38: una persona facturada (una certificación, RN-05). */
export type PersonaFacturada = ItemFacturado & {
  codigoCertificado: string;
  dni: string;
  apellidos: string;
  nombres: string;
  curso: string;
  fechaCurso: string;
  certificadora: string;
  aprobo: boolean;
};

type Detalle = 'equipos' | 'personas';

/** Reportes con exportación a Excel (sección 3.10). */
@Injectable()
export class ReportesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Ítems facturados de un tipo, por **fecha de factura** (extremos inclusivos). Cada ítem trae su
   * monto sin IGV, su IGV (18% del monto, por ítem), el total y el total en soles (RN-09: las
   * facturas en USD con su propio tipo de cambio). Se calcula en céntimos.
   */
  private base(detalle: Detalle, { desde, hasta }: Periodo) {
    validarPeriodo(desde, hasta);
    const pct = FACTURACION.igvPorcentaje;
    const qb = this.dataSource
      .createQueryBuilder()
      .from('factura_items', 'i')
      .innerJoin('facturas', 'f', '"f"."id" = "i"."facturaId"')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"')
      .innerJoin('empresas', 'emp', '"emp"."id" = "ot"."empresaId"');
    if (detalle === 'equipos') {
      qb.innerJoin('ot_equipos', 'e', '"e"."id" = "i"."otEquipoId"');
    } else {
      qb.innerJoin('ot_personas', 'p', '"p"."id" = "i"."otPersonaId"').innerJoin(
        'cursos',
        'c',
        '"c"."id" = "ot"."cursoId"',
      );
    }
    if (desde) qb.andWhere('"f"."fecha" >= :desde', { desde });
    if (hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta });

    const montoC = `ROUND("i"."monto" * 100)`;
    const igvC = `ROUND("i"."monto" * ${pct})`;
    const totalSolesC = `ROUND((${montoC} + ${igvC}) * COALESCE("f"."tipoCambio", 1))`;
    const columnasComunes = (q: SelectQueryBuilder<ObjectLiteral>) =>
      q
        .addSelect('"f"."fecha"::text', 'fecha')
        .addSelect('"f"."id"', 'facturaId')
        .addSelect('"f"."numero"', 'numeroFactura')
        .addSelect('"f"."moneda"', 'moneda')
        .addSelect('"f"."tipoCambio"', 'tipoCambio')
        .addSelect('"f"."pagado"', 'pagado')
        .addSelect('"ot"."id"', 'otId')
        .addSelect('"ot"."codigo"', 'otCodigo')
        .addSelect('"emp"."razonSocial"', 'empresa')
        .addSelect('"emp"."ruc"', 'ruc')
        .addSelect(`${montoC}::bigint`, 'montoC')
        .addSelect(`${igvC}::bigint`, 'igvC')
        .addSelect(`${totalSolesC}::bigint`, 'totalSolesC');
    return { qb, montoC, totalSolesC, columnasComunes };
  }

  /** Totales del periodo en soles: ítems, facturas, sin IGV, IGV y total. */
  private async totales(detalle: Detalle, periodo: Periodo) {
    const { qb, montoC, totalSolesC } = this.base(detalle, periodo);
    const t = await qb
      .select('COUNT(*)::int', 'items')
      .addSelect('COUNT(DISTINCT "f"."id")::int', 'facturas')
      .addSelect(`COALESCE(SUM(ROUND(${montoC} * COALESCE("f"."tipoCambio", 1))), 0)::bigint`, 'montoSoles')
      .addSelect(`COALESCE(SUM(${totalSolesC}), 0)::bigint`, 'totalSoles')
      .getRawOne<{ items: number; facturas: number; montoSoles: string; totalSoles: string }>();
    const monto = Number(t?.montoSoles ?? 0);
    const total = Number(t?.totalSoles ?? 0);
    return { items: t?.items ?? 0, facturas: t?.facturas ?? 0, monto: monto / 100, igv: (total - monto) / 100, total: total / 100 };
  }

  /** Filas de equipos (RF-37), en orden de fecha, N° de factura e ítem. */
  private filasEquipos(periodo: Periodo) {
    const { qb, columnasComunes } = this.base('equipos', periodo);
    return columnasComunes(qb.select('"e"."codigo"', 'codigoEquipo'))
      .addSelect('"e"."placa"', 'placa')
      .addSelect('"e"."tipoServicio"', 'tipoServicio')
      .addSelect('"e"."certificadora"', 'certificadora')
      .orderBy('"f"."fecha"', 'ASC')
      .addOrderBy('"f"."numero"', 'ASC')
      .addOrderBy('"e"."item"', 'ASC');
  }

  /** Filas de personas (RF-38): la certificadora y el curso son de la OT. */
  private filasPersonas(periodo: Periodo) {
    const { qb, columnasComunes } = this.base('personas', periodo);
    return columnasComunes(qb.select('"p"."codigo"', 'codigoCertificado'))
      .addSelect('"p"."dni"', 'dni')
      .addSelect('"p"."apellidos"', 'apellidos')
      .addSelect('"p"."nombres"', 'nombres')
      .addSelect('"p"."aprobo"', 'aprobo')
      .addSelect('"c"."nombre"', 'curso')
      .addSelect('"ot"."fechaCurso"::text', 'fechaCurso')
      .addSelect('"ot"."certificadora"', 'certificadora')
      .orderBy('"f"."fecha"', 'ASC')
      .addOrderBy('"f"."numero"', 'ASC')
      .addOrderBy('"p"."item"', 'ASC');
  }

  /** RF-37 en pantalla: página de filas y totales del periodo (en soles). */
  async equiposFacturados(periodo: Periodo, page = 1, limit = 50) {
    const totales = await this.totales('equipos', periodo);
    const data = await this.filasEquipos(periodo)
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<FilaRaw<EquipoFacturado>>();
    return {
      periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
      data: data.map((r) => aFila<EquipoFacturado>(r)),
      total: totales.items,
      page,
      limit,
      totales: { equipos: totales.items, facturas: totales.facturas, monto: totales.monto, igv: totales.igv, total: totales.total },
    };
  }

  /** RF-38 en pantalla: página de filas y totales del periodo (en soles). */
  async personasFacturadas(periodo: Periodo, page = 1, limit = 50) {
    const totales = await this.totales('personas', periodo);
    const data = await this.filasPersonas(periodo)
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<FilaRaw<PersonaFacturada>>();
    return {
      periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
      data: data.map((r) => aFila<PersonaFacturada>(r)),
      total: totales.items,
      page,
      limit,
      totales: { personas: totales.items, facturas: totales.facturas, monto: totales.monto, igv: totales.igv, total: totales.total },
    };
  }

  /** RF-37 exportado a Excel: todas las filas del periodo. */
  async equiposFacturadosExcel(periodo: Periodo, ahora = new Date()) {
    const { filas, recortado } = await todas<EquipoFacturado>(this.filasEquipos(periodo));
    return generarExcelEquipos(filas.map((r) => aFila<EquipoFacturado>(r)), periodo, ahora, recortado);
  }

  /** RF-38 exportado a Excel: todas las filas del periodo. */
  async personasFacturadasExcel(periodo: Periodo, ahora = new Date()) {
    const { filas, recortado } = await todas<PersonaFacturada>(this.filasPersonas(periodo));
    return generarExcelPersonas(filas.map((r) => aFila<PersonaFacturada>(r)), periodo, ahora, recortado);
  }
}

/** Hasta MAX_FILAS_EXCEL filas; avisa si había más. */
async function todas<T extends ItemFacturado>(qb: SelectQueryBuilder<ObjectLiteral>) {
  const filas = await qb.limit(MAX_FILAS_EXCEL + 1).getRawMany<FilaRaw<T>>();
  const recortado = filas.length > MAX_FILAS_EXCEL;
  if (recortado) filas.length = MAX_FILAS_EXCEL;
  return { filas, recortado };
}

/** Lo que devuelve la consulta: montos en céntimos y tipo de cambio como texto. */
type FilaRaw<T> = Omit<T, 'monto' | 'igv' | 'total' | 'totalSoles' | 'tipoCambio'> & {
  tipoCambio: string | null;
  montoC: string;
  igvC: string;
  totalSolesC: string;
};

function aFila<T extends ItemFacturado>(r: FilaRaw<T>): T {
  const { montoC, igvC, totalSolesC, tipoCambio, ...resto } = r;
  const monto = Number(montoC);
  const igv = Number(igvC);
  return {
    ...resto,
    tipoCambio: tipoCambio === null ? null : Number(tipoCambio),
    monto: monto / 100,
    igv: igv / 100,
    total: (monto + igv) / 100,
    totalSoles: Number(totalSolesC) / 100,
  } as unknown as T;
}

/** Columnas de factura y montos que comparten los reportes de ítems facturados. */
function columnasMonto<T extends ItemFacturado>(): ColumnaExcel<T>[] {
  return [
    { clave: 'moneda', titulo: 'Moneda', ancho: 8, valor: (f) => f.moneda },
    { clave: 'tipoCambio', titulo: 'Tipo de cambio', ancho: 10, valor: (f) => f.tipoCambio ?? '', formato: FORMATO_TIPO_CAMBIO },
    { clave: 'monto', titulo: 'Monto sin IGV', ancho: 14, valor: (f) => f.monto, formato: FORMATO_MONTO },
    { clave: 'igv', titulo: `IGV (${FACTURACION.igvPorcentaje}%)`, ancho: 12, valor: (f) => f.igv, formato: FORMATO_MONTO },
    { clave: 'total', titulo: 'Total', ancho: 14, valor: (f) => f.total, formato: FORMATO_MONTO },
    { clave: 'totalSoles', titulo: 'Total en soles', ancho: 16, valor: (f) => f.totalSoles, formato: FORMATO_MONTO },
    { clave: 'pagado', titulo: 'Pagado', ancho: 9, valor: (f) => (f.pagado ? 'Sí' : 'No') },
  ];
}

/** Arma el .xlsx del RF-37. Exportada para probarla sin base de datos. */
export function generarExcelEquipos(filas: EquipoFacturado[], periodo: Periodo, ahora: Date, recortado = false) {
  return generarExcel<EquipoFacturado>({
    titulo: 'Equipos facturados',
    periodo,
    ahora,
    recortado,
    filas,
    columnas: [
      { clave: 'fecha', titulo: 'Fecha factura', ancho: 12, valor: (f) => fechaExcel(f.fecha), formato: FORMATO_FECHA },
      { clave: 'numeroFactura', titulo: 'N° factura', ancho: 16, valor: (f) => f.numeroFactura },
      { clave: 'otCodigo', titulo: 'N° OT', ancho: 20, valor: (f) => f.otCodigo },
      { clave: 'codigoEquipo', titulo: 'Código de equipo', ancho: 22, valor: (f) => f.codigoEquipo },
      { clave: 'placa', titulo: 'Placa', ancho: 12, valor: (f) => f.placa },
      { clave: 'tipoServicio', titulo: 'Tipo de servicio', ancho: 22, valor: (f) => TIPO_SERVICIO_TEXTO[f.tipoServicio] ?? f.tipoServicio },
      { clave: 'certificadora', titulo: 'Certificadora', ancho: 14, valor: (f) => f.certificadora },
      { clave: 'empresa', titulo: 'Empresa', ancho: 40, valor: (f) => f.empresa },
      { clave: 'ruc', titulo: 'RUC', ancho: 13, valor: (f) => f.ruc, formato: FORMATO_TEXTO },
      ...columnasMonto<EquipoFacturado>(),
    ],
    totales: {
      columnaEtiqueta: 'empresa',
      etiqueta: `Total: ${filas.length} ${filas.length === 1 ? 'equipo' : 'equipos'}`,
      valores: { totalSoles: sumar(filas, (f) => f.totalSoles) },
    },
  });
}

/** Arma el .xlsx del RF-38. Exportada para probarla sin base de datos. */
export function generarExcelPersonas(filas: PersonaFacturada[], periodo: Periodo, ahora: Date, recortado = false) {
  return generarExcel<PersonaFacturada>({
    titulo: 'Personas facturadas',
    periodo,
    ahora,
    recortado,
    filas,
    columnas: [
      { clave: 'fecha', titulo: 'Fecha factura', ancho: 12, valor: (f) => fechaExcel(f.fecha), formato: FORMATO_FECHA },
      { clave: 'numeroFactura', titulo: 'N° factura', ancho: 16, valor: (f) => f.numeroFactura },
      { clave: 'otCodigo', titulo: 'N° OT', ancho: 20, valor: (f) => f.otCodigo },
      { clave: 'codigoCertificado', titulo: 'Código de certificado', ancho: 22, valor: (f) => f.codigoCertificado },
      { clave: 'dni', titulo: 'DNI', ancho: 10, valor: (f) => f.dni, formato: FORMATO_TEXTO },
      { clave: 'apellidos', titulo: 'Apellidos', ancho: 24, valor: (f) => f.apellidos },
      { clave: 'nombres', titulo: 'Nombres', ancho: 22, valor: (f) => f.nombres },
      { clave: 'curso', titulo: 'Curso', ancho: 28, valor: (f) => f.curso },
      { clave: 'fechaCurso', titulo: 'Fecha del curso', ancho: 12, valor: (f) => fechaExcel(f.fechaCurso), formato: FORMATO_FECHA },
      { clave: 'certificadora', titulo: 'Certificadora', ancho: 14, valor: (f) => f.certificadora },
      { clave: 'aprobo', titulo: 'Aprobó', ancho: 8, valor: (f) => (f.aprobo ? 'Sí' : 'No') },
      { clave: 'empresa', titulo: 'Empresa', ancho: 40, valor: (f) => f.empresa },
      { clave: 'ruc', titulo: 'RUC', ancho: 13, valor: (f) => f.ruc, formato: FORMATO_TEXTO },
      ...columnasMonto<PersonaFacturada>(),
    ],
    totales: {
      columnaEtiqueta: 'empresa',
      etiqueta: `Total: ${filas.length} ${filas.length === 1 ? 'persona' : 'personas'}`,
      valores: { totalSoles: sumar(filas, (f) => f.totalSoles) },
    },
  });
}
