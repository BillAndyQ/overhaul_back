import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { fechaLima } from '../ordenes-trabajo/dashboard-equipos.service.js';
import { validarPeriodo } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { type ColumnaExcel, FORMATO_MONTO, FORMATO_TEXTO, generarExcelHojas } from './excel.js';
import { FACTURACION } from '../facturas/facturacion.config.js';
import {
  armarMatrizCertificadoras,
  armarMatrizServicios,
  CAPACITACION,
  generarExcelIngresosCertificadora,
  generarExcelIngresosServicio,
  type GrupoItem,
  type MatrizItems,
} from './ingresos-servicio.js';
import {
  type Acumulado,
  aMontos,
  columnasDelRango,
  columnasMontos,
  Corte,
  sumarA,
  tituloPeriodo,
  vacio,
  valoresMontos,
} from './ingresos.js';

type Periodo = { desde?: string; hasta?: string };

type Grupo = {
  empresaId: number;
  razonSocial: string;
  ruc: string;
  periodo: string;
  facturas: number;
  ingreso: string;
  total: string;
  cobrado: string;
};

/** Reportes de ingresos (RF-39 a RF-42). Montos en soles; ingreso = subtotal sin IGV. */
@Injectable()
export class IngresosService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * RF-39: ingresos por empresa, con corte por mes o por año (matriz). Facturas por **fecha de
   * factura**; montos en soles (RN-09: las de USD con su propio tipo de cambio). Ingreso = subtotal
   * sin IGV; cobrado y por cobrar sobre el total con IGV (lo que paga el cliente). Empresas de mayor
   * a menor ingreso.
   */
  async porEmpresa(periodo: Periodo, corte: Corte, hoy = fechaLima()) {
    validarPeriodo(periodo.desde, periodo.hasta);
    const formato = corte === Corte.MES ? 'YYYY-MM' : 'YYYY';
    const qb = this.dataSource
      .createQueryBuilder()
      .from('facturas', 'f')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"')
      .innerJoin('empresas', 'emp', '"emp"."id" = "ot"."empresaId"');
    if (periodo.desde) qb.andWhere('"f"."fecha" >= :desde', { desde: periodo.desde });
    if (periodo.hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta: periodo.hasta });

    const extremos = await qb
      .clone()
      .select(`to_char(MIN("f"."fecha"), '${formato}')`, 'primero')
      .addSelect(`to_char(MAX("f"."fecha"), '${formato}')`, 'ultimo')
      .getRawOne<{ primero: string | null; ultimo: string | null }>();
    const columnas = columnasDelRango(corte, periodo, extremos ?? { primero: null, ultimo: null }, hoy);

    const tc = 'COALESCE("f"."tipoCambio", 1)';
    const grupos = await qb
      .clone()
      .select('"emp"."id"', 'empresaId')
      .addSelect('"emp"."razonSocial"', 'razonSocial')
      .addSelect('"emp"."ruc"', 'ruc')
      .addSelect(`to_char("f"."fecha", '${formato}')`, 'periodo')
      .addSelect('COUNT(*)::int', 'facturas')
      .addSelect(`SUM(ROUND("f"."subtotal" * ${tc} * 100))::bigint`, 'ingreso')
      .addSelect(`SUM(ROUND("f"."total" * ${tc} * 100))::bigint`, 'total')
      .addSelect(`COALESCE(SUM(ROUND("f"."total" * ${tc} * 100)) FILTER (WHERE "f"."pagado"), 0)::bigint`, 'cobrado')
      .groupBy('"emp"."id"')
      .addGroupBy('4')
      .getRawMany<Grupo>();

    return armarMatriz(grupos, columnas, corte, periodo);
  }

  /** RF-39 en Excel: la matriz y una hoja con el detalle empresa × periodo. */
  async porEmpresaExcel(periodo: Periodo, corte: Corte, ahora = new Date()) {
    return generarExcelIngresosEmpresa(await this.porEmpresa(periodo, corte, fechaLima(ahora)), periodo, ahora);
  }

  /**
   * RF-40: ingresos por mes de la factura, en soles: una fila por mes del periodo (los meses sin
   * facturas en 0), con el ingreso separado por tipo de OT. Mismos montos que RF-39.
   */
  async porMes(periodo: Periodo, hoy = fechaLima()) {
    validarPeriodo(periodo.desde, periodo.hasta);
    const qb = this.dataSource
      .createQueryBuilder()
      .from('facturas', 'f')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"');
    if (periodo.desde) qb.andWhere('"f"."fecha" >= :desde', { desde: periodo.desde });
    if (periodo.hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta: periodo.hasta });

    const extremos = await qb
      .clone()
      .select(`to_char(MIN("f"."fecha"), 'YYYY-MM')`, 'primero')
      .addSelect(`to_char(MAX("f"."fecha"), 'YYYY-MM')`, 'ultimo')
      .getRawOne<{ primero: string | null; ultimo: string | null }>();
    const meses = columnasDelRango(Corte.MES, periodo, extremos ?? { primero: null, ultimo: null }, hoy);

    const tc = 'COALESCE("f"."tipoCambio", 1)';
    const grupos = await qb
      .clone()
      .select(`to_char("f"."fecha", 'YYYY-MM')`, 'mes')
      .addSelect('"ot"."tipo"', 'tipo')
      .addSelect('COUNT(*)::int', 'facturas')
      .addSelect(`SUM(ROUND("f"."subtotal" * ${tc} * 100))::bigint`, 'ingreso')
      .addSelect(`SUM(ROUND("f"."total" * ${tc} * 100))::bigint`, 'total')
      .addSelect(`COALESCE(SUM(ROUND("f"."total" * ${tc} * 100)) FILTER (WHERE "f"."pagado"), 0)::bigint`, 'cobrado')
      .groupBy('1')
      .addGroupBy('2')
      .getRawMany<{ mes: string; tipo: TipoOt; facturas: number; ingreso: string; total: string; cobrado: string }>();

    return armarMeses(grupos, meses, periodo);
  }

  /** RF-40 en Excel. */
  async porMesExcel(periodo: Periodo, ahora = new Date()) {
    return generarExcelIngresosMes(await this.porMes(periodo, fechaLima(ahora)), periodo, ahora);
  }

  /**
   * RF-41: ingresos por tipo de servicio (matriz por mes o año). Se reparte **por ítem**: cada equipo
   * suma en el tipo de servicio de su detalle de factura; las personas, en "Capacitación".
   */
  porServicio(periodo: Periodo, corte: Corte, hoy = fechaLima()) {
    return this.porItem(periodo, corte, hoy, `COALESCE("e"."tipoServicio"::text, '${CAPACITACION}')`, armarMatrizServicios);
  }

  /** RF-41 en Excel: la matriz y una hoja con el detalle servicio × periodo. */
  async porServicioExcel(periodo: Periodo, corte: Corte, ahora = new Date()) {
    return generarExcelIngresosServicio(await this.porServicio(periodo, corte, fechaLima(ahora)), periodo, ahora);
  }

  /**
   * RF-42: ingresos por certificadora (matriz por mes o año), por ítem: en OT de Equipos la
   * certificadora de cada equipo; en OT de Personas, la de la OT.
   */
  porCertificadora(periodo: Periodo, corte: Corte, hoy = fechaLima()) {
    return this.porItem(
      periodo,
      corte,
      hoy,
      'COALESCE("e"."certificadora"::text, "ot"."certificadora"::text)',
      armarMatrizCertificadoras,
    );
  }

  /** RF-42 en Excel: la matriz y una hoja con el detalle certificadora × periodo. */
  async porCertificadoraExcel(periodo: Periodo, corte: Corte, ahora = new Date()) {
    return generarExcelIngresosCertificadora(await this.porCertificadora(periodo, corte, fechaLima(ahora)), periodo, ahora);
  }

  /**
   * Base de los reportes por ítem (RF-41, RF-42): agrupa los ítems facturados del periodo por la
   * expresión `grupo` y por mes o año. Montos en soles por ítem, como RF-37: ingreso = monto sin IGV,
   * IGV = 18% del ítem; cobrado y por cobrar sobre el total con IGV del ítem según la factura esté
   * pagada.
   */
  private async porItem(
    periodo: Periodo,
    corte: Corte,
    hoy: string,
    grupo: string,
    armar: (grupos: GrupoItem[], columnas: string[], corte: Corte, periodo: Periodo) => MatrizItems,
  ) {
    validarPeriodo(periodo.desde, periodo.hasta);
    const formato = corte === Corte.MES ? 'YYYY-MM' : 'YYYY';
    const qb = this.dataSource
      .createQueryBuilder()
      .from('factura_items', 'i')
      .innerJoin('facturas', 'f', '"f"."id" = "i"."facturaId"')
      .innerJoin('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"')
      .leftJoin('ot_equipos', 'e', '"e"."id" = "i"."otEquipoId"');
    if (periodo.desde) qb.andWhere('"f"."fecha" >= :desde', { desde: periodo.desde });
    if (periodo.hasta) qb.andWhere('"f"."fecha" <= :hasta', { hasta: periodo.hasta });

    const extremos = await qb
      .clone()
      .select(`to_char(MIN("f"."fecha"), '${formato}')`, 'primero')
      .addSelect(`to_char(MAX("f"."fecha"), '${formato}')`, 'ultimo')
      .getRawOne<{ primero: string | null; ultimo: string | null }>();
    const columnas = columnasDelRango(corte, periodo, extremos ?? { primero: null, ultimo: null }, hoy);

    const tc = 'COALESCE("f"."tipoCambio", 1)';
    const montoC = 'ROUND("i"."monto" * 100)';
    const igvC = `ROUND("i"."monto" * ${FACTURACION.igvPorcentaje})`;
    const totalC = `ROUND((${montoC} + ${igvC}) * ${tc})`;
    const grupos = await qb
      .clone()
      .select(grupo, 'clave')
      .addSelect(`to_char("f"."fecha", '${formato}')`, 'periodo')
      .addSelect('COUNT(*)::int', 'items')
      .addSelect('COUNT(DISTINCT "f"."id")::int', 'facturas')
      .addSelect(`SUM(ROUND(${montoC} * ${tc}))::bigint`, 'ingreso')
      .addSelect(`SUM(${totalC})::bigint`, 'total')
      .addSelect(`COALESCE(SUM(${totalC}) FILTER (WHERE "f"."pagado"), 0)::bigint`, 'cobrado')
      .groupBy('1')
      .addGroupBy('2')
      .getRawMany<GrupoItem>();

    return armar(grupos, columnas, corte, periodo);
  }
}

/** Arma las filas mensuales de RF-40 (céntimos → soles) y sus totales. Exportada para probarla. */
export function armarMeses(
  grupos: Array<{ mes: string; tipo: TipoOt; facturas: number; ingreso: string; total: string; cobrado: string }>,
  meses: string[],
  periodo: Periodo,
) {
  const porMes = new Map(meses.map((m) => [m, { total: vacio(), equipos: 0, personas: 0 }]));
  const total = { total: vacio(), equipos: 0, personas: 0 };
  for (const g of grupos) {
    const a: Acumulado = { ingreso: Number(g.ingreso), total: Number(g.total), cobrado: Number(g.cobrado), facturas: g.facturas };
    for (const destino of [porMes.get(g.mes), total]) {
      if (!destino) continue;
      sumarA(destino.total, a);
      if (g.tipo === TipoOt.EQUIPOS) destino.equipos += a.ingreso;
      else destino.personas += a.ingreso;
    }
  }
  const aFila = (x: { total: Acumulado; equipos: number; personas: number }) => ({
    /** Ingreso sin IGV de OT de Equipos y de Personas, en soles. */
    ingresoEquipos: x.equipos / 100,
    ingresoPersonas: x.personas / 100,
    ...aMontos(x.total),
  });
  return {
    periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
    filas: meses.map((mes) => ({ mes, ...aFila(porMes.get(mes)!) })),
    totales: aFila(total),
  };
}

/** Arma el .xlsx del RF-40. Exportada para probarla. */
export function generarExcelIngresosMes(r: ReturnType<typeof armarMeses>, periodo: Periodo, ahora: Date) {
  type Fila = ReturnType<typeof armarMeses>['filas'][number];
  return generarExcelHojas({
    periodo,
    ahora,
    detallePeriodo: 'Ingreso sin IGV por mes, en soles',
    hojas: [
      {
        titulo: 'Ingresos por mes',
        columnas: [
          { clave: 'mes', titulo: 'Mes', ancho: 12, valor: (f: Fila) => tituloPeriodo(f.mes) },
          { clave: 'ingresoEquipos', titulo: 'Ingreso OT Equipos (S/)', ancho: 17, valor: (f: Fila) => f.ingresoEquipos, formato: FORMATO_MONTO },
          { clave: 'ingresoPersonas', titulo: 'Ingreso OT Personas (S/)', ancho: 17, valor: (f: Fila) => f.ingresoPersonas, formato: FORMATO_MONTO },
          ...columnasMontos<Fila>(),
        ],
        filas: r.filas,
        totales: {
          columnaEtiqueta: 'mes',
          etiqueta: 'Total',
          valores: { ingresoEquipos: r.totales.ingresoEquipos, ingresoPersonas: r.totales.ingresoPersonas, ...valoresMontos(r.totales) },
        },
      },
    ],
  });
}

/** Arma la matriz empresa × periodo (céntimos → soles) con sus totales. Exportada para probarla. */
export function armarMatriz(grupos: Grupo[], columnas: string[], corte: Corte, periodo: Periodo) {
  const porEmpresa = new Map<
    number,
    { razonSocial: string; ruc: string; total: Acumulado; porPeriodo: Map<string, Acumulado> }
  >();
  const totalGeneral = vacio();
  const totalPorPeriodo = new Map<string, Acumulado>(columnas.map((c) => [c, vacio()]));

  for (const g of grupos) {
    const a: Acumulado = {
      ingreso: Number(g.ingreso),
      total: Number(g.total),
      cobrado: Number(g.cobrado),
      facturas: g.facturas,
    };
    let e = porEmpresa.get(g.empresaId);
    if (!e) {
      e = { razonSocial: g.razonSocial, ruc: g.ruc, total: vacio(), porPeriodo: new Map() };
      porEmpresa.set(g.empresaId, e);
    }
    e.porPeriodo.set(g.periodo, a);
    sumarA(e.total, a);
    sumarA(totalGeneral, a);
    const columna = totalPorPeriodo.get(g.periodo);
    if (columna) sumarA(columna, a);
  }

  const ingresoPorColumna = (mapa: Map<string, Acumulado>) =>
    Object.fromEntries(columnas.map((c) => [c, (mapa.get(c)?.ingreso ?? 0) / 100]));

  const filas = [...porEmpresa.entries()]
    .map(([empresaId, e]) => ({
      empresaId,
      razonSocial: e.razonSocial,
      ruc: e.ruc,
      /** Ingreso (sin IGV) de cada columna, en soles. */
      porPeriodo: ingresoPorColumna(e.porPeriodo),
      ...aMontos(e.total),
    }))
    .sort((a, b) => b.ingreso - a.ingreso || a.razonSocial.localeCompare(b.razonSocial));

  return {
    periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
    corte,
    columnas,
    filas,
    totales: { porPeriodo: ingresoPorColumna(totalPorPeriodo), ...aMontos(totalGeneral) },
    /** Detalle empresa × periodo, solo donde hubo facturas (hoja de detalle del Excel). */
    detalle: filas.flatMap((f) =>
      columnas.flatMap((c) => {
        const a = porEmpresa.get(f.empresaId)?.porPeriodo.get(c);
        return a ? [{ razonSocial: f.razonSocial, ruc: f.ruc, periodo: c, ...aMontos(a) }] : [];
      }),
    ),
  };
}

type Matriz = ReturnType<typeof armarMatriz>;

/** Arma el .xlsx del RF-39: la matriz y la hoja de detalle. Exportada para probarla. */
export function generarExcelIngresosEmpresa(r: Matriz, periodo: Periodo, ahora: Date) {
  type Fila = Matriz['filas'][number];
  type Detalle = Matriz['detalle'][number];
  const corteTexto = r.corte === Corte.MES ? 'por mes' : 'por año';

  const matriz: ColumnaExcel<Fila>[] = [
    { clave: 'razonSocial', titulo: 'Empresa', ancho: 40, valor: (f) => f.razonSocial },
    { clave: 'ruc', titulo: 'RUC', ancho: 13, valor: (f) => f.ruc, formato: FORMATO_TEXTO },
    ...r.columnas.map(
      (c): ColumnaExcel<Fila> => ({
        clave: `p_${c}`,
        titulo: tituloPeriodo(c),
        ancho: 13,
        valor: (f) => f.porPeriodo[c] ?? 0,
        formato: FORMATO_MONTO,
      }),
    ),
    ...columnasMontos<Fila>(),
  ];
  const detalle: ColumnaExcel<Detalle>[] = [
    { clave: 'razonSocial', titulo: 'Empresa', ancho: 40, valor: (f) => f.razonSocial },
    { clave: 'ruc', titulo: 'RUC', ancho: 13, valor: (f) => f.ruc, formato: FORMATO_TEXTO },
    { clave: 'periodo', titulo: r.corte === Corte.MES ? 'Mes' : 'Año', ancho: 10, valor: (f) => f.periodo },
    ...columnasMontos<Detalle>(),
  ];

  return generarExcelHojas({
    periodo,
    ahora,
    detallePeriodo: `Ingreso sin IGV ${corteTexto}, en soles`,
    hojas: [
      {
        titulo: 'Ingresos por empresa',
        columnas: matriz,
        filas: r.filas,
        totales: {
          columnaEtiqueta: 'razonSocial',
          etiqueta: `Total: ${r.filas.length} ${r.filas.length === 1 ? 'empresa' : 'empresas'}`,
          valores: {
            ...Object.fromEntries(r.columnas.map((c) => [`p_${c}`, r.totales.porPeriodo[c] ?? 0])),
            ...valoresMontos(r.totales),
          },
        },
      },
      {
        titulo: `Ingresos por empresa (detalle ${corteTexto})`,
        nombreHoja: 'Detalle',
        columnas: detalle,
        filas: r.detalle,
        totales: { columnaEtiqueta: 'razonSocial', etiqueta: 'Total', valores: valoresMontos(r.totales) },
      },
    ],
  });
}
