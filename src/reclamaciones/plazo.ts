import { hoyLima } from './numero-hoja.js';
import type { EstadoReclamacion } from './reclamacion.enums.js';

/** Plazo de respuesta: 15 días calendario desde la emisión (lo que indica el formulario). */
export const DIAS_PLAZO = 15;

/** Suma días a una fecha AAAA-MM-DD (cálculo en UTC, sin horario de verano). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Indicador de plazo (dato calculado, no un estado): vence el día de emisión + 15, en hora de Lima.
 * Solo una reclamación Pendiente puede estar vencida; ese día todavía está dentro del plazo.
 */
export function calcularPlazo(
  fechaEmision: Date,
  estado: EstadoReclamacion,
  ahora = new Date(),
) {
  const venceEl = sumarDias(hoyLima(fechaEmision), DIAS_PLAZO);
  const hoy = hoyLima(ahora);
  const diasRestantes = Math.round(
    (Date.parse(`${venceEl}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) /
      86_400_000,
  );
  return {
    venceEl,
    vencido: estado === 'Pendiente' && hoy > venceEl,
    /** Días que faltan (negativo si ya venció); null si ya fue respondida. */
    diasRestantes: estado === 'Pendiente' ? diasRestantes : null,
  };
}
