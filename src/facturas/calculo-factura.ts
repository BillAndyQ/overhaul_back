import { FACTURACION } from './facturacion.config.js';

export enum Moneda {
  PEN = 'PEN',
  USD = 'USD',
}

/** Montos en céntimos (enteros) para no arrastrar errores de punto flotante. */
const aCentimos = (monto: number) => Math.round(monto * 100);
const aMonto = (centimos: number) => centimos / 100;

export type TotalesFactura = {
  subtotal: number;
  igv: number;
  total: number;
  /** Total expresado en soles (en USD, con el tipo de cambio de la factura). */
  totalSoles: number;
  aplicaDetraccion: boolean;
  /** % aplicado, o null si no aplica. */
  porcentajeDetraccion: number | null;
  /** Monto de la detracción en soles (SUNAT la cobra en soles), o null si no aplica. */
  montoDetraccion: number | null;
};

/**
 * RF-25 y RF-26: subtotal = suma de los montos del detalle, IGV = 18% del subtotal, total = subtotal + IGV.
 * Detracción cuando el total en soles supera S/ 700 (RN-08); en dólares se convierte con `tipoCambio`.
 */
export function calcularTotales(
  montos: number[],
  moneda: Moneda,
  tipoCambio: number | null,
  config: { igvPorcentaje: number; umbralDetraccionSoles: number; detraccionPorcentaje: number } = FACTURACION,
): TotalesFactura {
  if (moneda === Moneda.USD && !(tipoCambio && tipoCambio > 0)) {
    throw new Error('Una factura en dólares necesita el tipo de cambio');
  }
  const subtotal = montos.reduce((suma, m) => suma + aCentimos(m), 0);
  const igv = Math.round((subtotal * config.igvPorcentaje) / 100);
  const total = subtotal + igv;
  const totalSoles = moneda === Moneda.USD ? Math.round(total * (tipoCambio as number)) : total;
  const aplicaDetraccion = totalSoles > aCentimos(config.umbralDetraccionSoles);

  return {
    subtotal: aMonto(subtotal),
    igv: aMonto(igv),
    total: aMonto(total),
    totalSoles: aMonto(totalSoles),
    aplicaDetraccion,
    porcentajeDetraccion: aplicaDetraccion ? config.detraccionPorcentaje : null,
    montoDetraccion: aplicaDetraccion ? aMonto(Math.round((totalSoles * config.detraccionPorcentaje) / 100)) : null,
  };
}
