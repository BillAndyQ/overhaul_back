import ExcelJS from 'exceljs';
import { textoPeriodo } from './textos.js';

/** Máximo de filas en un Excel (un año de facturación cabe de sobra). */
export const MAX_FILAS_EXCEL = 50_000;

export const FORMATO_MONTO = '#,##0.00';
export const FORMATO_FECHA = 'dd/mm/yyyy';
export const FORMATO_TIPO_CAMBIO = '0.0000';
export const FORMATO_TEXTO = '@';

/** Columna de un reporte: cómo se titula, su ancho, su formato y de dónde sale el valor. */
export type ColumnaExcel<T> = {
  clave: string;
  titulo: string;
  ancho: number;
  valor: (fila: T) => ExcelJS.CellValue;
  formato?: string;
};

/** "2026-11-27" → fecha de Excel (sin hora ni zona). */
export const fechaExcel = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};

/** Una hoja de un reporte. */
export type HojaExcel<T> = {
  /** Título del reporte (fila 1) y nombre de la hoja (hasta 31 caracteres). */
  titulo: string;
  /** Nombre de la hoja, si debe ser distinto del título. */
  nombreHoja?: string;
  columnas: ColumnaExcel<T>[];
  filas: T[];
  /** Fila final: un texto en la columna `columnaEtiqueta` y los valores por clave de columna. */
  totales?: { columnaEtiqueta: string; etiqueta: string; valores: Record<string, number> };
};

/**
 * Agrega una hoja de reporte con el formato común (sección 3.10): título, periodo y fecha de
 * generación, encabezado de color de marca fijo, filas con formato, autofiltro y una fila de totales.
 * Filas: el título en la 1, el periodo en la 2, el encabezado en la 4 y los datos desde la 5.
 */
function agregarHoja<T>(
  libro: ExcelJS.Workbook,
  { titulo, nombreHoja, columnas, filas, totales }: HojaExcel<T>,
  info: string,
) {
  const hoja = libro.addWorksheet((nombreHoja ?? titulo).slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }] });
  hoja.columns = columnas.map((c) => ({ key: c.clave, width: c.ancho }));

  hoja.getCell('A1').value = titulo;
  hoja.getCell('A1').font = { bold: true, size: 14 };
  hoja.getCell('A2').value = info;
  hoja.getCell('A2').font = { color: { argb: 'FF52525B' } };

  const encabezado = hoja.getRow(4);
  encabezado.values = columnas.map((c) => c.titulo);
  encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  encabezado.alignment = { vertical: 'middle', wrapText: true };
  encabezado.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } };
  });

  for (const fila of filas) {
    hoja.addRow(Object.fromEntries(columnas.map((c) => [c.clave, c.valor(fila)])));
  }
  if (totales) {
    const filaTotal = hoja.addRow({ [totales.columnaEtiqueta]: totales.etiqueta, ...totales.valores });
    filaTotal.font = { bold: true };
  }

  for (const c of columnas) if (c.formato) hoja.getColumn(c.clave).numFmt = c.formato;
  if (filas.length) {
    hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + filas.length, column: columnas.length } };
  }
}

/** Arma un .xlsx de reporte con una o más hojas (ver `agregarHoja`). */
export async function generarExcelHojas({
  periodo,
  ahora,
  recortado = false,
  hojas,
  detallePeriodo,
}: {
  periodo: { desde?: string; hasta?: string };
  ahora: Date;
  recortado?: boolean;
  // Cada hoja tiene su propio tipo de fila
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  hojas: HojaExcel<any>[];
  /** Texto extra en la línea del periodo (p. ej. "por mes"). */
  detallePeriodo?: string;
}): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'OVERSITE';
  libro.created = ahora;
  const info =
    `Periodo (fecha de factura): ${textoPeriodo(periodo.desde, periodo.hasta)}` +
    (detallePeriodo ? ` · ${detallePeriodo}` : '') +
    ` · Generado: ${ahora.toLocaleString('es-PE', { timeZone: 'America/Lima' })}` +
    (recortado ? ` · Se muestran las primeras ${MAX_FILAS_EXCEL.toLocaleString('es-PE')} filas` : '');
  for (const hoja of hojas) agregarHoja(libro, hoja, info);
  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Arma un .xlsx de una sola hoja (RF-37, RF-38). */
export function generarExcel<T>({
  titulo,
  periodo,
  ahora,
  columnas,
  filas,
  recortado = false,
  totales,
}: {
  titulo: string;
  periodo: { desde?: string; hasta?: string };
  ahora: Date;
  recortado?: boolean;
} & Omit<HojaExcel<T>, 'titulo' | 'nombreHoja'>): Promise<Buffer> {
  return generarExcelHojas({ periodo, ahora, recortado, hojas: [{ titulo, columnas, filas, totales }] });
}

/** Suma montos sin arrastrar errores de punto flotante. */
export const sumar = <T>(filas: T[], valor: (f: T) => number) =>
  filas.reduce((s, f) => s + Math.round(valor(f) * 100), 0) / 100;
