import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EstadoAvance } from './dashboard-equipos.service.js';
import { DashboardPersonasService, sqlEstadoAvancePersonas } from './dashboard-personas.service.js';

/**
 * Query builder simulado. Las respuestas se entregan en el orden en que el servicio las pide:
 * getRawMany → estados, participantes por día; getRawOne → participantes, extremos de los cursos.
 */
function simular({
  estados = [],
  participantes,
  extremos = { primera: null, ultima: null },
  porDia = [],
}: {
  estados?: Array<{ estado: EstadoAvance; cantidad: number }>;
  participantes?: number;
  extremos?: { primera: string | null; ultima: string | null };
  porDia?: Array<{ fecha: string; cantidad: number }>;
}) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValueOnce(estados).mockResolvedValueOnce(porDia),
    getRawOne: vi
      .fn()
      .mockResolvedValueOnce(participantes === undefined ? undefined : { cantidad: participantes })
      .mockResolvedValueOnce(extremos),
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

  it('sin periodo no filtra por fecha los totales', async () => {
    const { service, qb } = simular({ participantes: 1 });
    await service.resumen({}, '2026-11-27');
    // El único filtro por fecha es el del gráfico, con los extremos ya completados (sin cursos: hoy)
    expect(qb.andWhere.mock.calls).toEqual([
      ['"ot"."fechaCurso" >= :desde', { desde: '2026-11-27' }],
      ['"ot"."fechaCurso" <= :hasta', { hasta: '2026-11-27' }],
    ]);
  });

  it('RF-DP-04: un punto por día del periodo, con los días sin cursos en 0', async () => {
    const { service } = simular({ porDia: [{ fecha: '2026-11-02', cantidad: 5 }] });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-03' });

    expect(resumen.porDia).toEqual([
      { fecha: '2026-11-01', cantidad: 0 },
      { fecha: '2026-11-02', cantidad: 5 },
      { fecha: '2026-11-03', cantidad: 0 },
    ]);
  });

  it('RF-DP-04: sin periodo va del primer curso al último, aunque sea futuro', async () => {
    const { service } = simular({ extremos: { primera: '2026-11-26', ultima: '2026-11-29' } });
    const resumen = await service.resumen({}, '2026-11-27');
    expect(resumen.porDia.map((d) => d.fecha)).toEqual(['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
  });

  it('RF-DP-04: sin "hasta" y con cursos solo pasados, llega hasta hoy', async () => {
    const { service } = simular({ extremos: { primera: '2026-11-25', ultima: '2026-11-25' } });
    const resumen = await service.resumen({ desde: '2026-11-25' }, '2026-11-27');
    expect(resumen.porDia.map((d) => d.fecha)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27']);
  });

  it('RF-DP-04: sin cursos y sin periodo, un solo día (hoy) en 0', async () => {
    const { service } = simular({});
    const resumen = await service.resumen({}, '2026-11-27');
    expect(resumen.porDia).toEqual([{ fecha: '2026-11-27', cantidad: 0 }]);
  });

  it('RF-DP-04: rechaza un periodo de más de 10 años para el gráfico', async () => {
    const { service } = simular({});
    await expect(service.resumen({ desde: '2010-01-01', hasta: '2026-11-27' })).rejects.toThrow('demasiado largo');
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
