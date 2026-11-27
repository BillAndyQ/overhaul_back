const ZONA_HORARIA = 'America/Lima';

/** Mes y año de la fecha en hora de Perú (no del servidor, que puede estar en UTC). */
function mesYAnio(fecha: Date) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(fecha);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return { mes: valor('month'), anio: valor('year') };
}

/** N° OT (RF-08): OM-MM-AAAA-000001. El correlativo es global y nunca se reinicia. */
export function generarCodigoOt(numero: number, fecha: Date): string {
  const { mes, anio } = mesYAnio(fecha);
  return `OM-${mes}-${anio}-${String(numero).padStart(6, '0')}`;
}

/** Código de cada ítem de la OT (RF-09): OM-MM-AAAA-000001-1, -2, ... */
export function generarCodigoItem(codigoOt: string, item: number): string {
  return `${codigoOt}-${item}`;
}
