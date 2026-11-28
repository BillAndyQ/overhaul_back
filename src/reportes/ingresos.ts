import { BadRequestException } from '@nestjs/common';
import { mesesEntre } from '../facturas/dashboard-facturas.service.js';
import { type ColumnaExcel, FORMATO_MONTO } from './excel.js';

/** Corte de los reportes de ingresos (RF-39): por mes (AAAA-MM) o por año (AAAA). */
export enum Corte {
  MES = 'mes',
  ANIO = 'anio',
}

/** Más columnas que esto no se leen en una matriz: se pide un rango menor o el corte por año. */
export const MAX_COLUMNAS = 60;

/** Montos de un grupo, en céntimos de sol. */
export type Acumulado = { ingreso: number; total: number; cobrado: number; facturas: number };

/** Montos de un grupo, en soles, listos para mostrar. */
export type Montos = {
  /** Sin IGV (el ingreso). */
  ingreso: number;
  igv: number;
  /** Con IGV. */
  total: number;
  /** Total (con IGV) de las facturas pagadas. */
  cobrado: number;
  porCobrar: number;
  facturas: number;
};

export const vacio = (): Acumulado => ({ ingreso: 0, total: 0, cobrado: 0, facturas: 0 });

export function sumarA(destino: Acumulado, origen: Acumulado) {
  destino.ingreso += origen.ingreso;
  destino.total += origen.total;
  destino.cobrado += origen.cobrado;
  destino.facturas += origen.facturas;
}

export const aMontos = (a: Acumulado): Montos => ({
  ingreso: a.ingreso / 100,
  igv: (a.total - a.ingreso) / 100,
  total: a.total / 100,
  cobrado: a.cobrado / 100,
  porCobrar: (a.total - a.cobrado) / 100,
  facturas: a.facturas,
});

/** Todos los periodos (meses o años) entre dos claves del mismo corte, ambos incluidos. */
export function periodosEntre(inicio: string, fin: string, corte: Corte) {
  if (corte === Corte.MES) return mesesEntre(inicio, fin);
  const anios: string[] = [];
  for (let a = Number(inicio); a <= Number(fin) && anios.length <= MAX_COLUMNAS; a++) anios.push(String(a));
  return anios;
}

/**
 * Columnas de la matriz: del periodo de `desde` (o de la primera factura) al de `hasta` (o de la
 * última factura, o el actual si no hay facturas).
 */
export function columnasDelRango(
  corte: Corte,
  { desde, hasta }: { desde?: string; hasta?: string },
  extremos: { primero: string | null; ultimo: string | null },
  hoy: string,
) {
  const clave = (fecha: string) => (corte === Corte.MES ? fecha.slice(0, 7) : fecha.slice(0, 4));
  let inicio = desde ? clave(desde) : (extremos.primero ?? clave(hasta ?? hoy));
  let fin = hasta ? clave(hasta) : (extremos.ultimo ?? clave(hoy));
  if (fin < inicio) [inicio, fin] = [fin, inicio];
  const columnas = periodosEntre(inicio, fin, corte);
  if (columnas.length > MAX_COLUMNAS) {
    throw new BadRequestException(
      corte === Corte.MES
        ? `El periodo tiene más de ${MAX_COLUMNAS} meses. Elija un rango menor o el corte por año.`
        : `El periodo tiene más de ${MAX_COLUMNAS} años. Elija un rango menor.`,
    );
  }
  return columnas;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "2026-11" → "nov 2026"; "2026" → "2026". */
export const tituloPeriodo = (clave: string) =>
  clave.length === 7 ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}` : clave;

/** Columnas de montos (soles) de los reportes de ingresos. */
export function columnasMontos<T extends Montos>(): ColumnaExcel<T>[] {
  return [
    { clave: 'ingreso', titulo: 'Ingreso sin IGV (S/)', ancho: 16, valor: (f) => f.ingreso, formato: FORMATO_MONTO },
    { clave: 'igv', titulo: 'IGV (S/)', ancho: 13, valor: (f) => f.igv, formato: FORMATO_MONTO },
    { clave: 'total', titulo: 'Total (S/)', ancho: 15, valor: (f) => f.total, formato: FORMATO_MONTO },
    { clave: 'cobrado', titulo: 'Cobrado, con IGV (S/)', ancho: 16, valor: (f) => f.cobrado, formato: FORMATO_MONTO },
    { clave: 'porCobrar', titulo: 'Por cobrar, con IGV (S/)', ancho: 17, valor: (f) => f.porCobrar, formato: FORMATO_MONTO },
    { clave: 'facturas', titulo: 'Facturas', ancho: 9, valor: (f) => f.facturas },
  ];
}

export const valoresMontos = (t: Montos) => ({
  ingreso: t.ingreso,
  igv: t.igv,
  total: t.total,
  cobrado: t.cobrado,
  porCobrar: t.porCobrar,
  facturas: t.facturas,
});
