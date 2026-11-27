import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  DashboardEquiposService,
  diasEntre,
  EstadoAvance,
  sqlEstadoAvance,
  sqlFechaRegistroLima,
} from './dashboard-equipos.service.js';

/**
 * Query builder simulado. Cada consulta del servicio termina en getRawMany o getRawOne;
 * las respuestas se entregan en el orden en que el servicio las pide.
 */
function simular({
  estados = [],
  primera = null,
  porDia = [],
  clientes = [],
}: {
  estados?: Array<{ estado: EstadoAvance; cantidad: number }>;
  primera?: string | null;
  porDia?: Array<{ fecha: string; cantidad: number }>;
  clientes?: Array<{ empresaId: number; razonSocial: string; ruc: string; ordenes: number; equipos: number }>;
}) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getRawMany: vi
      .fn()
      .mockResolvedValueOnce(estados)
      .mockResolvedValueOnce(porDia)
      .mockResolvedValueOnce(clientes),
    getRawOne: vi.fn().mockResolvedValue({ fecha: primera }),
  };
  const dataSource = { createQueryBuilder: () => qb } as unknown as DataSource;
  return { service: new DashboardEquiposService(dataSource), qb };
}

describe('DashboardEquiposService', () => {
  it('RF-DE-01 y RF-DE-02: total y cantidad por estado, solo de OT de Equipos', async () => {
    const { service, qb } = simular({
      estados: [
        { estado: EstadoAvance.PENDIENTE, cantidad: 3 },
        { estado: EstadoAvance.CERRADA, cantidad: 2 },
      ],
    });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-03' });

    expect(qb.where).toHaveBeenCalledWith('"ot"."tipo" = :tipo', { tipo: 'equipos' });
    expect(resumen.porEstado).toEqual({ pendientes: 3, enProceso: 0, cerradas: 2 });
    expect(resumen.totalOrdenes).toBe(5);
  });

  it('el estado de avance se basa en estado cerrado y en archivos de los equipos', () => {
    const sql = sqlEstadoAvance('ot');
    expect(sql).toContain(`"ot"."estado" = 'cerrada'`);
    expect(sql).toContain('"ot_equipo_archivos"');
    expect(sql).toContain(`'en_proceso'`);
  });

  it('RF-DE-03: filtra por fecha de registro en hora de Lima, con extremos inclusivos', async () => {
    const { service, qb } = simular({});
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-30' });

    const fecha = sqlFechaRegistroLima('ot');
    expect(fecha).toContain(`AT TIME ZONE 'America/Lima'`);
    expect(qb.andWhere).toHaveBeenCalledWith(`${fecha} >= :desde`, { desde: '2026-11-01' });
    expect(qb.andWhere).toHaveBeenCalledWith(`${fecha} <= :hasta`, { hasta: '2026-11-30' });
    expect(resumen.periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('RF-DE-03: rechaza "desde" posterior a "hasta"', async () => {
    const { service } = simular({});
    await expect(service.resumen({ desde: '2026-12-01', hasta: '2026-11-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('RF-DE-04: un punto por día del periodo, con los días sin órdenes en 0', async () => {
    const { service } = simular({ porDia: [{ fecha: '2026-11-02', cantidad: 4 }] });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-03' });

    expect(resumen.porDia).toEqual([
      { fecha: '2026-11-01', cantidad: 0 },
      { fecha: '2026-11-02', cantidad: 4 },
      { fecha: '2026-11-03', cantidad: 0 },
    ]);
  });

  it('RF-DE-04: sin periodo va desde la primera OT hasta hoy', async () => {
    const { service } = simular({ primera: '2026-11-25', porDia: [{ fecha: '2026-11-25', cantidad: 1 }] });
    const resumen = await service.resumen({}, '2026-11-27');

    expect(resumen.porDia.map((d) => d.fecha)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27']);
  });

  it('RF-DE-04: sin OT y sin periodo, un solo día (hoy) en 0', async () => {
    const { service } = simular({ primera: null });
    const resumen = await service.resumen({}, '2026-11-27');
    expect(resumen.porDia).toEqual([{ fecha: '2026-11-27', cantidad: 0 }]);
  });

  it('RF-DE-04: "desde" en el futuro sin "hasta" no deja la serie vacía', async () => {
    const { service } = simular({});
    const resumen = await service.resumen({ desde: '2026-12-10' }, '2026-11-27');
    expect(resumen.porDia).toEqual([{ fecha: '2026-12-10', cantidad: 0 }]);
  });

  it('RF-DE-04: rechaza un periodo de más de 10 años para el gráfico', async () => {
    const { service } = simular({});
    await expect(service.resumen({ desde: '2010-01-01', hasta: '2026-11-27' })).rejects.toThrow('demasiado largo');
  });

  it('RF-DE-05: clientes con OT en el periodo, ordenados por cantidad de órdenes', async () => {
    const lista = [
      { empresaId: 2, razonSocial: 'Minera B', ruc: '20100000002', ordenes: 3, equipos: 7 },
      { empresaId: 1, razonSocial: 'Minera A', ruc: '20100000001', ordenes: 1, equipos: 1 },
    ];
    const { service, qb } = simular({ clientes: lista });
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-03' });

    expect(resumen.clientes).toEqual({ activos: 2, lista });
    expect(qb.innerJoin).toHaveBeenCalledWith('empresas', 'emp', '"emp"."id" = "ot"."empresaId"');
    expect(qb.orderBy).toHaveBeenCalledWith('"ordenes"', 'DESC');
  });

  it('RF-DE-05: sin OT en el periodo no hay clientes activos', async () => {
    const { service } = simular({});
    const resumen = await service.resumen({ desde: '2026-11-01', hasta: '2026-11-03' });
    expect(resumen.clientes).toEqual({ activos: 0, lista: [] });
  });

  it('diasEntre cruza fin de mes y año bisiesto', () => {
    expect(diasEntre('2024-02-28', '2024-03-01')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
    expect(diasEntre('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01']);
  });
});
