import { DataSource } from 'typeorm';
import { DashboardEquiposService, EstadoAvance, sqlEstadoAvance } from './dashboard-equipos.service.js';

describe('DashboardEquiposService', () => {
  const conFilas = (filas: Array<{ estado: EstadoAvance; cantidad: number }>) => {
    const qb = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue(filas),
    };
    const dataSource = { createQueryBuilder: () => qb } as unknown as DataSource;
    return { service: new DashboardEquiposService(dataSource), qb };
  };

  it('RF-DE-01 y RF-DE-02: total y cantidad por estado, solo de OT de Equipos', async () => {
    const { service, qb } = conFilas([
      { estado: EstadoAvance.PENDIENTE, cantidad: 3 },
      { estado: EstadoAvance.CERRADA, cantidad: 2 },
    ]);

    const resumen = await service.resumen();

    expect(qb.where).toHaveBeenCalledWith('"ot"."tipo" = :tipo', { tipo: 'equipos' });
    expect(resumen.porEstado).toEqual({ pendientes: 3, enProceso: 0, cerradas: 2 });
    expect(resumen.totalOrdenes).toBe(5);
  });

  it('sin OT: todo en cero', async () => {
    const { service } = conFilas([]);
    const resumen = await service.resumen();
    expect(resumen.totalOrdenes).toBe(0);
    expect(resumen.porEstado).toEqual({ pendientes: 0, enProceso: 0, cerradas: 0 });
  });

  it('el estado de avance se basa en estado cerrado y en archivos de los equipos', () => {
    const sql = sqlEstadoAvance('ot');
    expect(sql).toContain(`"ot"."estado" = 'cerrada'`);
    expect(sql).toContain('"ot_equipo_archivos"');
    expect(sql).toContain(`'en_proceso'`);
  });
});
