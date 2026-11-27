import { IsEnum, IsOptional } from 'class-validator';
import { PeriodoDashboardDto } from '../../ordenes-trabajo/dto/periodo-dashboard.dto.js';
import { Corte } from '../ingresos.js';

/** Reportes de ingresos (RF-39 a RF-42): periodo por fecha de factura y corte por mes o por año. */
export class IngresosDto extends PeriodoDashboardDto {
  @IsOptional()
  @IsEnum(Corte, { message: 'El corte debe ser "mes" o "anio"' })
  corte: Corte = Corte.MES;
}
