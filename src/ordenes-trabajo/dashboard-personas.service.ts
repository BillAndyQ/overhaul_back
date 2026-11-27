import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { diasEntre, EstadoAvance, fechaLima, MAX_DIAS_GRAFICO } from './dashboard-equipos.service.js';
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
   * - RF-DP-04: participantes por día del curso, con los días sin cursos en 0.
   */
  async resumen(periodo: PeriodoDashboardDto = {}, hoy = fechaLima()) {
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
      porDia: await this.porDia(desde, hasta, hoy),
      generadoEn: new Date().toISOString(),
    };
  }

  /**
   * RF-DP-04: participantes por fecha del curso, un punto por cada día del periodo.
   * Un extremo abierto se completa con los cursos registrados: sin `desde`, el día del primer curso;
   * sin `hasta`, el día del último curso o hoy, el que sea posterior (hay cursos programados a futuro).
   */
  private async porDia(desde: string | undefined, hasta: string | undefined, hoy: string) {
    let inicio = desde;
    let fin = hasta;
    if (!inicio || !fin) {
      const extremos = await this.otDelPeriodo(desde, hasta)
        .select('MIN("ot"."fechaCurso")::text', 'primera')
        .addSelect('MAX("ot"."fechaCurso")::text', 'ultima')
        .getRawOne<{ primera: string | null; ultima: string | null }>();
      if (!fin) fin = extremos?.ultima && extremos.ultima > hoy ? extremos.ultima : hoy;
      if (!inicio) inicio = extremos?.primera ?? (fin < hoy ? fin : hoy);
    }
    if (fin < inicio) fin = inicio; // p. ej. "desde" posterior a hoy y a todos los cursos

    const dias = diasEntre(inicio, fin);
    if (dias.length > MAX_DIAS_GRAFICO) {
      throw new BadRequestException(
        `El periodo es demasiado largo para el gráfico por día (máximo ${MAX_DIAS_GRAFICO} días). Elija un rango menor.`,
      );
    }

    const conteos = await this.otDelPeriodo(inicio, fin)
      .innerJoin('ot_personas', 'p', '"p"."otId" = "ot"."id"')
      .select('"ot"."fechaCurso"::text', 'fecha')
      .addSelect('COUNT(*)::int', 'cantidad')
      .groupBy('1')
      .getRawMany<{ fecha: string; cantidad: number }>();
    const porFecha = new Map(conteos.map((c) => [c.fecha, c.cantidad]));

    return dias.map((fecha) => ({ fecha, cantidad: porFecha.get(fecha) ?? 0 }));
  }
}
