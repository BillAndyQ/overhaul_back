import type { Proveedor } from './reclamacion.enums.js';

const ZONA_HORARIA = 'America/Lima';

/** Año de la fecha en hora de Perú (no del servidor, que puede estar en UTC). */
export function anioLima(fecha = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA_HORARIA,
      year: 'numeric',
    }).format(fecha),
  );
}

/** Fecha AAAA-MM-DD en hora de Perú. */
export function hoyLima(fecha = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA }).format(
    fecha,
  );
}

/** Prefijo del N° de hoja de cada empresa. OVERHAUL conserva el formato original. */
const PREFIJOS: Record<Proveedor, string> = { OVERHAUL: 'LR', PREXA: 'LR-PX' };

/**
 * N° de hoja (RF-REC-012): LR-AAAA-000001 (OVERHAUL) o LR-PX-AAAA-000001 (PREXA).
 * El correlativo es de cada empresa y vuelve a 1 cada año (hora de Lima).
 */
export function generarNumeroHoja(
  anio: number,
  correlativo: number,
  proveedor: Proveedor = 'OVERHAUL',
): string {
  return `${PREFIJOS[proveedor]}-${anio}-${String(correlativo).padStart(6, '0')}`;
}
