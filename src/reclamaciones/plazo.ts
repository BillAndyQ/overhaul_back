import { hoyLima } from './numero-hoja.js';
import type { EstadoReclamacion } from './reclamacion.enums.js';

/**
 * Plazo de respuesta: 15 días HÁBILES improrrogables desde la emisión (Código de Protección y
 * Defensa del Consumidor, art. 24, y Reglamento del Libro de Reclamaciones modificado por el
 * DS 101-2022-PCM). CL-05.
 */
export const DIAS_HABILES_PLAZO = 15;

/**
 * Feriados nacionales fijos (MM-DD). Si una ley agrega o quita uno, actualizar esta lista.
 * Los "días no laborables" que se decretan para el sector público no cuentan como feriados.
 */
const FERIADOS_FIJOS = new Set([
  '01-01', // Año Nuevo
  '05-01', // Día del Trabajo
  '06-07', // Batalla de Arica y Día de la Bandera
  '06-29', // San Pedro y San Pablo
  '07-23', // Día de la Fuerza Aérea del Perú
  '07-28', // Fiestas Patrias
  '07-29', // Fiestas Patrias
  '08-06', // Batalla de Junín
  '08-30', // Santa Rosa de Lima
  '10-08', // Combate de Angamos
  '11-01', // Todos los Santos
  '12-08', // Inmaculada Concepción
  '12-09', // Batalla de Ayacucho
  '12-25', // Navidad
]);

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher, calendario gregoriano), AAAA-MM-DD. */
export function domingoDePascua(anio: number): string {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Suma días a una fecha AAAA-MM-DD (cálculo en UTC, sin horario de verano). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lunes a viernes que no sea feriado nacional (incluye Jueves y Viernes Santo). */
export function esDiaHabil(fecha: string): boolean {
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) return false;
  if (FERIADOS_FIJOS.has(fecha.slice(5))) return false;
  const pascua = domingoDePascua(Number(fecha.slice(0, 4)));
  return fecha !== sumarDias(pascua, -3) && fecha !== sumarDias(pascua, -2);
}

/** Fecha en que se cumplen `dias` días hábiles contados desde el día siguiente a `fecha`. */
export function sumarDiasHabiles(fecha: string, dias: number): string {
  let actual = fecha;
  let contados = 0;
  while (contados < dias) {
    actual = sumarDias(actual, 1);
    if (esDiaHabil(actual)) contados++;
  }
  return actual;
}

/** Días hábiles en el intervalo (desde, hasta]; 0 si hasta <= desde. */
export function diasHabilesEntre(desde: string, hasta: string): number {
  let n = 0;
  for (let f = sumarDias(desde, 1); f <= hasta; f = sumarDias(f, 1)) {
    if (esDiaHabil(f)) n++;
  }
  return n;
}

/**
 * Indicador de plazo (dato calculado, no un estado): vence al cumplirse 15 días hábiles desde la
 * emisión, en hora de Lima. Solo una reclamación Pendiente puede estar vencida; el día del
 * vencimiento todavía está dentro del plazo. `diasRestantes` se cuenta en días hábiles.
 */
export function calcularPlazo(
  fechaEmision: Date,
  estado: EstadoReclamacion,
  ahora = new Date(),
) {
  const venceEl = sumarDiasHabiles(hoyLima(fechaEmision), DIAS_HABILES_PLAZO);
  const hoy = hoyLima(ahora);
  const vencido = hoy > venceEl;
  const diasRestantes = vencido
    ? // Al menos -1: un sábado tras vencer un viernes no suma días hábiles, pero ya venció
      Math.min(-1, -diasHabilesEntre(venceEl, hoy))
    : diasHabilesEntre(hoy, venceEl);
  return {
    venceEl,
    vencido: estado === 'Pendiente' && vencido,
    /** Días hábiles que faltan (negativo si ya venció); null si ya fue respondida. */
    diasRestantes: estado === 'Pendiente' ? diasRestantes : null,
  };
}
