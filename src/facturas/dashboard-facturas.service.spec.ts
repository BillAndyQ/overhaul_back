import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DashboardFacturasService } from './dashboard-facturas.service.js';

/** Query builder simulado: el resumen termina en getRawOne (bigint llega como texto). */
function simular(fila?: { cantidad: number; cantidadDolares: number; subtotal: string; total: string }) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    getRawOne: vi.fn().mockResolvedValue(fila),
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
    const { resumen } = await service.resumen();
    expect(qb.innerJoin).not.toHaveBeenCalled();
    expect(qb.andWhere).not.toHaveBeenCalled();
    expect(resumen).toEqual({ cantidad: 0, cantidadDolares: 0, subtotal: 0, igv: 0, total: 0 });
  });

  it('rechaza "desde" posterior a "hasta"', async () => {
    const { service } = simular(undefined);
    await expect(service.resumen({ desde: '2026-12-01', hasta: '2026-11-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
