import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DashboardFacturasService, mesesEntre } from './dashboard-facturas.service.js';

type Fila = {
  cantidad: number;
  cantidadDolares: number;
  subtotal: string;
  total: string;
  cobradas?: number;
  montoCobrado?: string;
  conDetraccion?: number;
  montoDetraccion?: string;
  detraccionesPagadas?: number;
  montoDetraccionPagada?: string;
};

/**
 * Query builder simulado (bigint llega como texto). Respuestas en el orden en que el servicio las
 * pide: getRawOne → resumen, extremos del gráfico; getRawMany → meses.
 */
function simular(
  fila?: Fila,
  {
    extremos = { primero: null, ultimo: null },
    meses = [],
  }: {
    extremos?: { primero: string | null; ultimo: string | null };
    meses?: Array<{ mes: string; facturado: string; cobrado: string }>;
  } = {},
) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    getRawOne: vi.fn().mockResolvedValueOnce(fila).mockResolvedValueOnce(extremos),
    getRawMany: vi.fn().mockResolvedValue(meses),
  };
  const dataSource = { createQueryBuilder: () => qb } as unknown as DataSource;
  return { service: new DashboardFacturasService(dataSource), qb };
}

describe('DashboardFacturasService', () => {
  it('RF-DF-01: cantidad, subtotal, IGV y total en soles (céntimos → soles)', async () => {
    const { service } = simular({ cantidad: 3, cantidadDolares: 1, subtotal: '418550', total: '493889' });
    const { resumen } = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(resumen).toEqual({ cantidad: 3, cantidadDolares: 1, subtotal: 4185.5, igv: 753.39, total: 4938.89 });
  });

  it('RF-DF-03: cobrado (pagadas) y por cobrar (el resto), en soles', async () => {
    const { service } = simular({
      cantidad: 3, cantidadDolares: 1, subtotal: '418550', total: '493889', cobradas: 1, montoCobrado: '118000',
    });
    const { cobranza } = await service.resumen();
    expect(cobranza).toEqual({ cobrado: { cantidad: 1, monto: 1180 }, porCobrar: { cantidad: 2, monto: 3758.89 } });
  });

  it('RF-DF-04: detracciones pagadas y pendientes', async () => {
    const { service } = simular({
      cantidad: 3, cantidadDolares: 0, subtotal: '0', total: '0',
      conDetraccion: 2, montoDetraccion: '24780', detraccionesPagadas: 1, montoDetraccionPagada: '14160',
    });
    const { detraccion } = await service.resumen();
    expect(detraccion).toEqual({
      cantidad: 2,
      monto: 247.8,
      pagada: { cantidad: 1, monto: 141.6 },
      pendiente: { cantidad: 1, monto: 106.2 },
    });
  });

  it('convierte las facturas en dólares con su propio tipo de cambio', async () => {
    const { service, qb } = simular({ cantidad: 0, cantidadDolares: 0, subtotal: '0', total: '0' });
    await service.resumen();
    const sql = qb.addSelect.mock.calls.map(([s]) => String(s)).join(' ');
    expect(sql).toContain('COALESCE("f"."tipoCambio", 1)');
  });

  it('RF-DF-02: filtra por fecha de factura (inclusiva) y por tipo de OT', async () => {
    const { service, qb } = simular({ cantidad: 0, cantidadDolares: 0, subtotal: '0', total: '0' });
    const r = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30', tipo: 'personas' as never });

    expect(qb.innerJoin).toHaveBeenCalledWith('ordenes_trabajo', 'ot', '"ot"."id" = "f"."otId"');
    expect(qb.andWhere).toHaveBeenCalledWith('"ot"."tipo" = :tipo', { tipo: 'personas' });
    expect(qb.andWhere).toHaveBeenCalledWith('"f"."fecha" >= :desde', { desde: '2026-11-01' });
    expect(qb.andWhere).toHaveBeenCalledWith('"f"."fecha" <= :hasta', { hasta: '2026-11-30' });
    expect(r).toMatchObject({ periodo: { desde: '2026-11-01', hasta: '2026-11-30' }, tipo: 'personas' });
  });

  it('sin tipo no une la OT ni filtra', async () => {
    const { service, qb } = simular(undefined);
    const { resumen } = await service.resumen({}, '2026-11-27');
    expect(qb.innerJoin).not.toHaveBeenCalled();
    expect(qb.andWhere).not.toHaveBeenCalled();
    expect(resumen).toEqual({ cantidad: 0, cantidadDolares: 0, subtotal: 0, igv: 0, total: 0 });
  });

  it('sin facturas, cobranza y detracción en cero', async () => {
    const { service } = simular(undefined);
    const r = await service.resumen();
    expect(r.cobranza).toEqual({ cobrado: { cantidad: 0, monto: 0 }, porCobrar: { cantidad: 0, monto: 0 } });
    expect(r.detraccion.pendiente).toEqual({ cantidad: 0, monto: 0 });
  });

  it('RF-DF-05: un punto por mes del periodo, los meses sin facturas en 0', async () => {
    const { service } = simular(undefined, { meses: [{ mes: '2026-10', facturado: '11800', cobrado: '0' }] });
    const { porMes } = await service.resumen({ desde: '2026-09-15', hasta: '2026-11-20' });
    expect(porMes).toEqual([
      { mes: '2026-09', facturado: 0, cobrado: 0 },
      { mes: '2026-10', facturado: 118, cobrado: 0 },
      { mes: '2026-11', facturado: 0, cobrado: 0 },
    ]);
  });

  it('RF-DF-05: sin periodo va del mes de la primera factura al mes actual', async () => {
    const { service } = simular(undefined, { extremos: { primero: '2026-08', ultimo: '2026-10' } });
    const { porMes } = await service.resumen({}, '2026-11-27');
    expect(porMes.map((p) => p.mes)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
  });

  it('RF-DF-05: rechaza más de 240 meses', async () => {
    const { service } = simular(undefined);
    await expect(service.resumen({ desde: '2000-01-01', hasta: '2026-11-27' })).rejects.toThrow('demasiado largo');
  });

  it('mesesEntre cruza el año', () => {
    expect(mesesEntre('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(mesesEntre('2026-05', '2026-05')).toEqual(['2026-05']);
  });

  it('rechaza "desde" posterior a "hasta"', async () => {
    const { service } = simular(undefined);
    await expect(service.resumen({ desde: '2026-12-01', hasta: '2026-11-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
