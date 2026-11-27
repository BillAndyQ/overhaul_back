import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PeriodoDashboardDto } from './dto/periodo-dashboard.dto.js';
import { TipoOt } from './ot.enums.js';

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
   */
  async resumen(periodo: PeriodoDashboardDto = {}) {
    const { desde, hasta } = periodo;
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('La fecha "desde" no puede ser posterior a "hasta"');
    }

    const totales = await this.otDelPeriodo(desde, hasta)
      .leftJoin('ot_personas', 'p', '"p"."otId" = "ot"."id"')
      .select('COUNT(DISTINCT "ot"."id")::int', 'ordenes')
      .addSelect('COUNT("p"."id")::int', 'participantes')
      .getRawOne<{ ordenes: number; participantes: number }>();

    return {
      periodo: { desde: desde ?? null, hasta: hasta ?? null },
      totalOrdenes: totales?.ordenes ?? 0,
      totalParticipantes: totales?.participantes ?? 0,
      generadoEn: new Date().toISOString(),
    };
  }
}
