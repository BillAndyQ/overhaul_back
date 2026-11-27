import { TipoServicio } from '../ordenes-trabajo/ot.enums.js';

/** Nombres de los tipos de servicio para los reportes (los mismos que muestra la interfaz). */
export const TIPO_SERVICIO_TEXTO: Record<string, string> = {
  [TipoServicio.NDT]: 'NDT',
  [TipoServicio.IZAJE]: 'Izaje',
  [TipoServicio.MANTENIMIENTO_INDUSTRIAL]: 'Mantenimiento industrial',
  [TipoServicio.FARADAY]: 'Faraday',
  [TipoServicio.METROLOGIA]: 'Metrología',
  [TipoServicio.CALCULO_ESTRUCTURAL]: 'Cálculo estructural',
};

/** "01/11/2026 – 30/11/2026", "desde 01/11/2026", "todas las fechas". */
export function textoPeriodo(desde?: string, hasta?: string) {
  const f = (v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
  if (desde && hasta) return desde === hasta ? f(desde) : `${f(desde)} – ${f(hasta)}`;
  if (desde) return `desde ${f(desde)}`;
  if (hasta) return `hasta ${f(hasta)}`;
  return 'todas las fechas';
}

/** Nombre del archivo: equipos-facturados_2026-11-01_2026-11-30.xlsx */
export function nombreArchivo(base: string, desde?: string, hasta?: string) {
  const rango = desde || hasta ? `_${desde ?? 'inicio'}_${hasta ?? 'hoy'}` : '_todo';
  return `${base}${rango}.xlsx`;
}
