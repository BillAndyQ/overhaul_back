import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EstadoAvance } from './dashboard-equipos.service.js';
import { PeriodoDashboardDto } from './dto/periodo-dashboard.dto.js';
import { EstadoOt, TipoOt } from './ot.enums.js';

/**
 * Expresión SQL del estado de avance de la OT de Personas `alias` (pregunta 31: misma regla que
 * en Equipos, `sqlEstadoAvance`). Se calcula, no se guarda:
 * - cerrada: la OT está cerrada.
 * - en_proceso: abierta y al menos un participante ya tiene un archivo (hoy, el certificado).
 * - pendiente: abierta y ningún participante tiene archivos.
 */
export const sqlEstadoAvancePersonas = (alias: string) => `CASE
  WHEN "${alias}"."estado" = '${EstadoOt.CERRADA}' THEN '${EstadoAvance.CERRADA}'
  WHEN EXISTS (
    SELECT 1 FROM "ot_persona_archivos" "a"
    INNER JOIN "ot_personas" "p" ON "p"."id" = "a"."personaId"
    WHERE "p"."otId" = "${alias}"."id"
  ) THEN '${EstadoAvance.EN_PROCESO}'
  ELSE '${EstadoAvance.PENDIENTE}'
END`;

/** Dashboard de OT Personas (sección 3.4.1 del requerimiento, RF-DP-XX). */
@Injectable()
export class DashboardPersonasService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * OT de Personas cuyo curso se dicta en el periodo (pregunta 32: el periodo usa la **fecha del
   * curso**, que es una fecha sin hora, así que no hay conversión de zona). Extremos inclusivos.
   */
  private otDelPeriodo(desde?: string, hasta?: string) {
    const qb = this.dataSource
      .createQueryBuilder()
      .from('ordenes_trabajo', 'ot')
      .where('"ot"."tipo" = :tipo', { tipo: TipoOt.PERSONAS });
    if (desde) qb.andWhere('"ot"."fechaCurso" >= :desde', { desde });
    if (hasta) qb.andWhere('"ot"."fechaCurso" <= :hasta', { hasta });
    return qb;
  }

  /**
   * Indicadores del periodo. Sin `desde` ni `hasta` se consideran todas las OT.
   * - RF-DP-01: total de OT de Personas y total de participantes (cada registro de una persona en
   *   una OT cuenta una vez: la misma persona en dos cursos son dos participantes).
   * - RF-DP-02: cantidad de OT por estado de avance (el porcentaje lo calcula el frontend).
   */
  async resumen(periodo: PeriodoDashboardDto = {}) {
    const { desde, hasta } = periodo;
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('La fecha "desde" no puede ser posterior a "hasta"');
    }

    const filas = await this.otDelPeriodo(desde, hasta)
      .select(sqlEstadoAvancePersonas('ot'), 'estado')
      .addSelect('COUNT(*)::int', 'cantidad')
      .groupBy('1')
      .getRawMany<{ estado: EstadoAvance; cantidad: number }>();
    const cantidad = (estado: EstadoAvance) => filas.find((f) => f.estado === estado)?.cantidad ?? 0;
    const porEstado = {
      pendientes: cantidad(EstadoAvance.PENDIENTE),
      enProceso: cantidad(EstadoAvance.EN_PROCESO),
      cerradas: cantidad(EstadoAvance.CERRADA),
    };

    const participantes = await this.otDelPeriodo(desde, hasta)
      .innerJoin('ot_personas', 'p', '"p"."otId" = "ot"."id"')
      .select('COUNT(*)::int', 'cantidad')
      .getRawOne<{ cantidad: number }>();

    return {
      periodo: { desde: desde ?? null, hasta: hasta ?? null },
      totalOrdenes: porEstado.pendientes + porEstado.enProceso + porEstado.cerradas,
      totalParticipantes: participantes?.cantidad ?? 0,
      porEstado,
      generadoEn: new Date().toISOString(),
    };
  }
}
