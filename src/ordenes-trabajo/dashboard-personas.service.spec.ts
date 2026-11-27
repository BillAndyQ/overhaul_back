import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DashboardPersonasService } from './dashboard-personas.service.js';

/** Query builder simulado: la consulta de totales termina en getRawOne. */
function simular(totales: { ordenes: number; participantes: number } | undefined) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    getRawOne: vi.fn().mockResolvedValue(totales),
  };
  const dataSource = { createQueryBuilder: () => qb } as unknown as DataSource;
  return { service: new DashboardPersonasService(dataSource), qb };
}

describe('DashboardPersonasService', () => {
  it('RF-DP-01: total de OT y de participantes, solo de OT de Personas', async () => {
    const { service, qb } = simular({ ordenes: 2, participantes: 7 });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(qb.where).toHaveBeenCalledWith('"ot"."tipo" = :tipo', { tipo: 'personas' });
    expect(qb.leftJoin).toHaveBeenCalledWith('ot_personas', 'p', '"p"."otId" = "ot"."id"');
    expect(resumen).toMatchObject({ totalOrdenes: 2, totalParticipantes: 7 });
  });

  it('el periodo filtra por fecha del curso, con extremos inclusivos', async () => {
    const { service, qb } = simular({ ordenes: 0, participantes: 0 });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(qb.andWhere).toHaveBeenCalledWith('"ot"."fechaCurso" >= :desde', { desde: '2026-11-01' });
    expect(qb.andWhere).toHaveBeenCalledWith('"ot"."fechaCurso" <= :hasta', { hasta: '2026-11-30' });
    expect(resumen.periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('sin periodo no filtra por fecha', async () => {
    const { service, qb } = simular({ ordenes: 1, participantes: 1 });
    await service.resumen({});
    expect(qb.andWhere).not.toHaveBeenCalled();
  });

  it('sin resultados devuelve ceros', async () => {
    const { service } = simular(undefined);
    const resumen = await service.resumen({});
    expect(resumen).toMatchObject({ totalOrdenes: 0, totalParticipantes: 0 });
  });

  it('rechaza "desde" posterior a "hasta"', async () => {
    const { service } = simular(undefined);
    await expect(service.resumen({ desde: '2026-12-01', hasta: '2026-11-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
