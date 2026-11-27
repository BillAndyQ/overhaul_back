/**
 * Parámetros de facturación (RN-07, RN-08). Los mantiene el equipo de desarrollo, como los permisos.
 * Cada factura guarda el % de detracción que se le aplicó: cambiar este valor no altera las ya registradas.
 */
export const FACTURACION = {
  /** RN-07: IGV sobre el subtotal. */
  igvPorcentaje: 18,
  /** RN-08: la detracción aplica cuando el total en soles supera este monto. */
  umbralDetraccionSoles: 700,
  /** % de detracción (pregunta 14, por confirmar; 12% es la tasa general de servicios de SUNAT). */
  detraccionPorcentaje: 12,
} as const;
