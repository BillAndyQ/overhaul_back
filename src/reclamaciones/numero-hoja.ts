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

/** N° de hoja (RF-REC-012): LR-AAAA-000001. El correlativo vuelve a 1 cada año (hora de Lima). */
export function generarNumeroHoja(anio: number, correlativo: number): string {
  return `LR-${anio}-${String(correlativo).padStart(6, '0')}`;
}
