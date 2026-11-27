import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EstadoOt, TipoOt } from './ot.enums.js';

/** Estado de avance de una OT de Equipos en el dashboard (pregunta 23 del requerimiento). */
export enum EstadoAvance {
  PENDIENTE = 'pendiente',
  EN_PROCESO = 'en_proceso',
  CERRADA = 'cerrada',
}

/**
 * Expresión SQL del estado de avance de la OT `alias` (se calcula, no se guarda):
 * - cerrada: la OT está cerrada.
 * - en_proceso: abierta y al menos uno de sus equipos ya tiene un archivo (certificado, informe o foto).
 * - pendiente: abierta y ningún equipo tiene archivos.
 */
export const sqlEstadoAvance = (alias: string) => `CASE
  WHEN "${alias}"."estado" = '${EstadoOt.CERRADA}' THEN '${EstadoAvance.CERRADA}'
  WHEN EXISTS (
    SELECT 1 FROM "ot_equipo_archivos" "a"
    INNER JOIN "ot_equipos" "e" ON "e"."id" = "a"."equipoId"
    WHERE "e"."otId" = "${alias}"."id"
  ) THEN '${EstadoAvance.EN_PROCESO}'
  ELSE '${EstadoAvance.PENDIENTE}'
END`;

/** Dashboard de OT Equipos (sección 3.3.1 del requerimiento, RF-DE-XX). */
@Injectable()
export class DashboardEquiposService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Indicadores del dashboard:
   * - RF-DE-01: total de OT de Equipos registradas.
   * - RF-DE-02: cantidad por estado de avance (el porcentaje lo calcula el frontend).
   * El filtro por periodo (RF-DE-03) y los demás indicadores se agregan aquí.
   */
  async resumen() {
    const filas = await this.dataSource
      .createQueryBuilder()
      .select(sqlEstadoAvance('ot'), 'estado')
      .addSelect('COUNT(*)::int', 'cantidad')
      .from('ordenes_trabajo', 'ot')
      .where('"ot"."tipo" = :tipo', { tipo: TipoOt.EQUIPOS })
      .groupBy('1')
      .getRawMany<{ estado: EstadoAvance; cantidad: number }>();

    const cantidad = (estado: EstadoAvance) => filas.find((f) => f.estado === estado)?.cantidad ?? 0;
    const porEstado = {
      pendientes: cantidad(EstadoAvance.PENDIENTE),
      enProceso: cantidad(EstadoAvance.EN_PROCESO),
      cerradas: cantidad(EstadoAvance.CERRADA),
    };

    return {
      totalOrdenes: porEstado.pendientes + porEstado.enProceso + porEstado.cerradas,
      porEstado,
      generadoEn: new Date().toISOString(),
    };
  }
}
