import type { Request } from 'express';

/**
 * IP del visitante. El backend no está expuesto a internet: las peticiones públicas llegan
 * reenviadas por el servidor de web-corporativa, que pone la IP real en `X-Forwarded-For`.
 * Sin ese encabezado, se usa la IP de la conexión.
 */
export function ipCliente(req: Pick<Request, 'headers' | 'ip'>): string {
  const reenviada = req.headers['x-forwarded-for'];
  const primera = (Array.isArray(reenviada) ? reenviada[0] : reenviada)
    ?.split(',')[0]
    ?.trim();
  return primera || req.ip || 'desconocida';
}
