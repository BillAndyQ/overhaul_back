import { IsDateString, IsOptional, Matches } from 'class-validator';

const FORMATO = { message: 'La fecha debe tener el formato AAAA-MM-DD' };

/**
 * RF-DE-03: periodo del dashboard por fecha de registro de la OT (hora de Lima, pregunta 28).
 * Ambas fechas son opcionales e inclusivas; sin ninguna, se consideran todas las OT.
 */
export class PeriodoDashboardDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, FORMATO)
  @IsDateString({ strict: true }, { message: 'La fecha "desde" no es válida' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, FORMATO)
  @IsDateString({ strict: true }, { message: 'La fecha "hasta" no es válida' })
  hasta?: string;
}
