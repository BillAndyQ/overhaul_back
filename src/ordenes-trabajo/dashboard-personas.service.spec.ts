import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EstadoAvance } from './dashboard-equipos.service.js';
import { DashboardPersonasService, sqlEstadoAvancePersonas } from './dashboard-personas.service.js';

/**
 * Query builder simulado: el conteo por estado termina en getRawMany y el de participantes en
 * getRawOne.
 */
function simular({
  estados = [],
  participantes,
}: {
  estados?: Array<{ estado: EstadoAvance; cantidad: number }>;
  participantes?: number;
}) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue(estados),
    getRawOne: vi.fn().mockResolvedValue(participantes === undefined ? undefined : { cantidad: participantes }),
  };
  const dataSource = { createQueryBuilder: () => qb } as unknown as DataSource;
  return { service: new DashboardPersonasService(dataSource), qb };
}

describe('DashboardPersonasService', () => {
  it('RF-DP-01 y RF-DP-02: total de OT, por estado y participantes, solo de OT de Personas', async () => {
    const { service, qb } = simular({
      estados: [
        { estado: EstadoAvance.PENDIENTE, cantidad: 1 },
        { estado: EstadoAvance.EN_PROCESO, cantidad: 2 },
      ],
      participantes: 7,
    });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(qb.where).toHaveBeenCalledWith('"ot"."tipo" = :tipo', { tipo: 'personas' });
    expect(qb.innerJoin).toHaveBeenCalledWith('ot_personas', 'p', '"p"."otId" = "ot"."id"');
    expect(resumen).toMatchObject({
      totalOrdenes: 3,
      totalParticipantes: 7,
      porEstado: { pendientes: 1, enProceso: 2, cerradas: 0 },
    });
  });

  it('RF-DP-02: el estado se basa en estado cerrado y en archivos de los participantes', () => {
    const sql = sqlEstadoAvancePersonas('ot');
    expect(sql).toContain(`"ot"."estado" = 'cerrada'`);
    expect(sql).toContain('"ot_persona_archivos"');
    expect(sql).toContain(`'en_proceso'`);
  });

  it('el periodo filtra por fecha del curso, con extremos inclusivos', async () => {
    const { service, qb } = simular({ participantes: 0 });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(qb.andWhere).toHaveBeenCalledWith('"ot"."fechaCurso" >= :desde', { desde: '2026-11-01' });
    expect(qb.andWhere).toHaveBeenCalledWith('"ot"."fechaCurso" <= :hasta', { hasta: '2026-11-30' });
    expect(resumen.periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('sin periodo no filtra por fecha', async () => {
    const { service, qb } = simular({ participantes: 1 });
    await service.resumen({});
    expect(qb.andWhere).not.toHaveBeenCalled();
  });

  it('sin resultados devuelve ceros', async () => {
    const { service } = simular({});
    const resumen = await service.resumen({});
    expect(resumen).toMatchObject({
      totalOrdenes: 0,
      totalParticipantes: 0,
      porEstado: { pendientes: 0, enProceso: 0, cerradas: 0 },
    });
  });

  it('rechaza "desde" posterior a "hasta"', async () => {
    const { service } = simular({});
    await expect(service.resumen({ desde: '2026-12-01', hasta: '2026-11-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
