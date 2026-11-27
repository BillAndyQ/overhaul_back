import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PeriodoDashboardDto } from './dto/periodo-dashboard.dto.js';
import { EstadoOt, TipoOt } from './ot.enums.js';

/**
 * Fecha de registro de la OT `alias` en hora de Lima (pregunta 28).
 * `createdAt` se guarda sin zona, en la zona de la sesión de la base (hoy UTC): se interpreta en
 * esa zona y se pasa a Lima, así funciona aunque el servidor de producción use otra zona.
 */
export const sqlFechaRegistroLima = (alias: string) =>
  `(("${alias}"."createdAt"::timestamptz) AT TIME ZONE 'America/Lima')::date`;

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

  /** OT de Equipos registradas en el periodo (consulta base de todos los indicadores). */
  private otDelPeriodo(desde?: string, hasta?: string) {
    const qb = this.dataSource
      .createQueryBuilder()
      .from('ordenes_trabajo', 'ot')
      .where('"ot"."tipo" = :tipo', { tipo: TipoOt.EQUIPOS });
    if (desde) qb.andWhere(`${sqlFechaRegistroLima('ot')} >= :desde`, { desde });
    if (hasta) qb.andWhere(`${sqlFechaRegistroLima('ot')} <= :hasta`, { hasta });
    return qb;
  }

  /**
   * Indicadores del dashboard, para las OT registradas en el periodo (RF-DE-03, RF-DE-11):
   * - RF-DE-01: total de OT de Equipos.
   * - RF-DE-02: cantidad por estado de avance (el porcentaje lo calcula el frontend).
   * - RF-DE-04: cantidad por día de registro, con los días sin órdenes en 0.
   * - RF-DE-05: clientes (empresas) con OT en el periodo; esos son los clientes activos (pregunta 27).
   * Sin `desde` ni `hasta` se consideran todas las OT.
   */
  async resumen(periodo: PeriodoDashboardDto = {}, hoy = fechaLima()) {
    const { desde, hasta } = periodo;
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('La fecha "desde" no puede ser posterior a "hasta"');
    }

    const filas = await this.otDelPeriodo(desde, hasta)
      .select(sqlEstadoAvance('ot'), 'estado')
      .addSelect('COUNT(*)::int', 'cantidad')
      .groupBy('1')
      .getRawMany<{ estado: EstadoAvance; cantidad: number }>();

    const cantidad = (estado: EstadoAvance) => filas.find((f) => f.estado === estado)?.cantidad ?? 0;
    const porEstado = {
      pendientes: cantidad(EstadoAvance.PENDIENTE),
      enProceso: cantidad(EstadoAvance.EN_PROCESO),
      cerradas: cantidad(EstadoAvance.CERRADA),
    };

    return {
      periodo: { desde: desde ?? null, hasta: hasta ?? null },
      totalOrdenes: porEstado.pendientes + porEstado.enProceso + porEstado.cerradas,
      porEstado,
      porDia: await this.porDia(desde, hasta, hoy),
      clientes: await this.clientes(desde, hasta),
      generadoEn: new Date().toISOString(),
    };
  }

  /**
   * RF-DE-04: OT por día de registro (hora de Lima), un punto por cada día del periodo.
   * Un extremo abierto se completa así: sin `desde`, el día de la primera OT; sin `hasta`, hoy.
   */
  private async porDia(desde: string | undefined, hasta: string | undefined, hoy: string) {
    let inicio = desde;
    if (!inicio) {
      const primera = await this.otDelPeriodo(undefined, hasta)
        .select(`MIN(${sqlFechaRegistroLima('ot')})::text`, 'fecha')
        .getRawOne<{ fecha: string | null }>();
      inicio = primera?.fecha ?? hasta ?? hoy;
    }
    let fin = hasta ?? hoy;
    if (fin < inicio) fin = inicio; // p. ej. "desde" en el futuro sin "hasta"

    const dias = diasEntre(inicio, fin);
    if (dias.length > MAX_DIAS_GRAFICO) {
      throw new BadRequestException(
        `El periodo es demasiado largo para el gráfico por día (máximo ${MAX_DIAS_GRAFICO} días). Elija un rango menor.`,
      );
    }

    const conteos = await this.otDelPeriodo(inicio, fin)
      .select(`${sqlFechaRegistroLima('ot')}::text`, 'fecha')
      .addSelect('COUNT(*)::int', 'cantidad')
      .groupBy('1')
      .getRawMany<{ fecha: string; cantidad: number }>();
    const porFecha = new Map(conteos.map((c) => [c.fecha, c.cantidad]));

    return dias.map((fecha) => ({ fecha, cantidad: porFecha.get(fecha) ?? 0 }));
  }


/**
   * RF-DE-05: empresas con al menos una OT de Equipos en el periodo, de la que más órdenes tiene a la
   * que menos (empate: por razón social). Cliente activo = empresa con OT en el periodo (pregunta 27),
   * así la cantidad responde al filtro; no depende de si la empresa está activa en el catálogo.
   */
  private async clientes(desde?: string, hasta?: string) {
    const filas = await this.otDelPeriodo(desde, hasta)
      .innerJoin('empresas', 'emp', '"emp"."id" = "ot"."empresaId"')
      .leftJoin('ot_equipos', 'eq', '"eq"."otId" = "ot"."id"')
      .select('"emp"."id"', 'empresaId')
      .addSelect('"emp"."razonSocial"', 'razonSocial')
      .addSelect('"emp"."ruc"', 'ruc')
      .addSelect('COUNT(DISTINCT "ot"."id")::int', 'ordenes')
      .addSelect('COUNT("eq"."id")::int', 'equipos')
      .groupBy('"emp"."id"')
      .orderBy('"ordenes"', 'DESC')
      .addOrderBy('"emp"."razonSocial"', 'ASC')
      .getRawMany<{ empresaId: number; razonSocial: string; ruc: string; ordenes: number; equipos: number }>();

    return { activos: filas.length, lista: filas };
  }
}

/** Unos 10 años de días: más que eso no se lee en un gráfico por día. */
export const MAX_DIAS_GRAFICO = 3660;

/** Fecha de hoy (AAAA-MM-DD) en hora de Lima. */
export function fechaLima(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(fecha);
}

/** Todos los días entre dos fechas AAAA-MM-DD, ambas incluidas (cálculo en UTC, sin horario de verano). */
export function diasEntre(inicio: string, fin: string) {
  const dias: string[] = [];
  const d = new Date(`${inicio}T00:00:00Z`);
  const ultimo = new Date(`${fin}T00:00:00Z`).getTime();
  while (d.getTime() <= ultimo && dias.length <= MAX_DIAS_GRAFICO) {
    dias.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
}
