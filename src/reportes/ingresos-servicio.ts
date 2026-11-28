import { type ColumnaExcel, FORMATO_MONTO, generarExcelHojas } from './excel.js';
import { type Acumulado, aMontos, columnasMontos, Corte, sumarA, tituloPeriodo, vacio, valoresMontos } from './ingresos.js';
import { TIPO_SERVICIO_TEXTO } from './textos.js';

type Periodo = { desde?: string; hasta?: string };

/**
 * Reportes de ingresos repartidos **por ítem** de factura (RF-41 por tipo de servicio, RF-42 por
 * certificadora): cada equipo o persona facturado suma en el grupo que le corresponde.
 */

/** Grupo × periodo como lo devuelve la consulta (montos en céntimos de sol, como texto). */
export type GrupoItem = {
  clave: string;
  periodo: string;
  items: number;
  facturas: number;
  ingreso: string;
  total: string;
  cobrado: string;
};

/**
 * Matriz grupo × periodo (céntimos → soles), de mayor a menor ingreso, con sus totales.
 * `items`: equipos o personas facturados; `facturas`: facturas distintas del grupo.
 */
export function armarMatrizItems(
  grupos: GrupoItem[],
  columnas: string[],
  corte: Corte,
  periodo: Periodo,
  nombre: (clave: string) => string,
) {
  type Fila = { total: Acumulado; items: number; porPeriodo: Map<string, Acumulado & { items: number }> };
  const porClave = new Map<string, Fila>();
  const totalGeneral = vacio();
  let itemsGeneral = 0;
  const totalPorPeriodo = new Map<string, Acumulado>(columnas.map((c) => [c, vacio()]));

  for (const g of grupos) {
    const a = { ingreso: Number(g.ingreso), total: Number(g.total), cobrado: Number(g.cobrado), facturas: g.facturas };
    let f = porClave.get(g.clave);
    if (!f) {
      f = { total: vacio(), items: 0, porPeriodo: new Map() };
      porClave.set(g.clave, f);
    }
    f.porPeriodo.set(g.periodo, { ...a, items: g.items });
    sumarA(f.total, a);
    f.items += g.items;
    sumarA(totalGeneral, a);
    itemsGeneral += g.items;
    const columna = totalPorPeriodo.get(g.periodo);
    if (columna) sumarA(columna, a);
  }

  const ingresoPorColumna = (mapa: Map<string, Acumulado>) =>
    Object.fromEntries(columnas.map((c) => [c, (mapa.get(c)?.ingreso ?? 0) / 100]));

  const filas = [...porClave.entries()]
    .map(([clave, f]) => ({
      clave,
      nombre: nombre(clave),
      porPeriodo: ingresoPorColumna(f.porPeriodo),
      items: f.items,
      ...aMontos(f.total),
    }))
    .sort((a, b) => b.ingreso - a.ingreso || a.nombre.localeCompare(b.nombre, 'es'));

  return {
    periodo: { desde: periodo.desde ?? null, hasta: periodo.hasta ?? null },
    corte,
    columnas,
    filas,
    totales: { porPeriodo: ingresoPorColumna(totalPorPeriodo), items: itemsGeneral, ...aMontos(totalGeneral) },
    detalle: filas.flatMap((f) =>
      columnas.flatMap((c) => {
        const a = porClave.get(f.clave)?.porPeriodo.get(c);
        return a ? [{ nombre: f.nombre, periodo: c, items: a.items, ...aMontos(a) }] : [];
      }),
    ),
  };
}

export type MatrizItems = ReturnType<typeof armarMatrizItems>;

/** Arma el .xlsx de un reporte por ítem: la matriz y la hoja de detalle. */
export function generarExcelIngresosItems(
  r: MatrizItems,
  periodo: Periodo,
  ahora: Date,
  textos: { titulo: string; nombreHoja: string; encabezado: string },
) {
  type Fila = MatrizItems['filas'][number];
  type Detalle = MatrizItems['detalle'][number];
  const corteTexto = r.corte === Corte.MES ? 'por mes' : 'por año';
  const items = { clave: 'items', titulo: 'Ítems facturados', ancho: 10 };

  const matriz: ColumnaExcel<Fila>[] = [
    { clave: 'nombre', titulo: textos.encabezado, ancho: 30, valor: (f) => f.nombre },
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
    { ...items, valor: (f) => f.items },
  ];
  const detalle: ColumnaExcel<Detalle>[] = [
    { clave: 'nombre', titulo: textos.encabezado, ancho: 30, valor: (f) => f.nombre },
    { clave: 'periodo', titulo: r.corte === Corte.MES ? 'Mes' : 'Año', ancho: 10, valor: (f) => f.periodo },
    ...columnasMontos<Detalle>(),
    { ...items, valor: (f) => f.items },
  ];

  return generarExcelHojas({
    periodo,
    ahora,
    detallePeriodo: `Ingreso sin IGV ${corteTexto}, en soles, por ítem facturado`,
    hojas: [
      {
        titulo: textos.titulo,
        nombreHoja: textos.nombreHoja,
        columnas: matriz,
        filas: r.filas,
        totales: {
          columnaEtiqueta: 'nombre',
          etiqueta: 'Total',
          valores: {
            ...Object.fromEntries(r.columnas.map((c) => [`p_${c}`, r.totales.porPeriodo[c] ?? 0])),
            ...valoresMontos(r.totales),
            items: r.totales.items,
          },
        },
      },
      {
        titulo: `${textos.titulo} (detalle ${corteTexto})`,
        nombreHoja: 'Detalle',
        columnas: detalle,
        filas: r.detalle,
        totales: {
          columnaEtiqueta: 'nombre',
          etiqueta: 'Total',
          valores: { ...valoresMontos(r.totales), items: r.totales.items },
        },
      },
    ],
  });
}

// ---- RF-41: por tipo de servicio ----

/** Clave de la fila de lo facturado en OT de Personas (no tiene tipo de servicio). */
export const CAPACITACION = 'CAPACITACION';

/** Nombre de cada fila: el tipo de servicio del equipo, o "Capacitación (OT Personas)". */
export const nombreServicio = (clave: string) =>
  clave === CAPACITACION ? 'Capacitación (OT Personas)' : (TIPO_SERVICIO_TEXTO[clave] ?? clave);

export const armarMatrizServicios = (grupos: GrupoItem[], columnas: string[], corte: Corte, periodo: Periodo) =>
  armarMatrizItems(grupos, columnas, corte, periodo, nombreServicio);

export const generarExcelIngresosServicio = (r: MatrizItems, periodo: Periodo, ahora: Date) =>
  generarExcelIngresosItems(r, periodo, ahora, {
    titulo: 'Ingresos por tipo de servicio',
    nombreHoja: 'Ingresos por servicio',
    encabezado: 'Tipo de servicio',
  });

// ---- RF-42: por certificadora ----

/** La certificadora se muestra tal cual (OVERHAUL, PREXA). */
export const armarMatrizCertificadoras = (grupos: GrupoItem[], columnas: string[], corte: Corte, periodo: Periodo) =>
  armarMatrizItems(grupos, columnas, corte, periodo, (clave) => clave);

export const generarExcelIngresosCertificadora = (r: MatrizItems, periodo: Periodo, ahora: Date) =>
  generarExcelIngresosItems(r, periodo, ahora, {
    titulo: 'Ingresos por certificadora',
    nombreHoja: 'Ingresos por certificadora',
    encabezado: 'Certificadora',
  });
