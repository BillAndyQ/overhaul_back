import { IsDateString, IsOptional, Matches } from 'class-validator';

const FORMATO = { message: 'La fecha debe tener el formato AAAA-MM-DD' };

/**
 * Periodo de los dashboards. Ambas fechas son opcionales e inclusivas; sin ninguna, se consideran
 * todas las OT. OT Equipos (RF-DE-03) filtra por fecha de registro en hora de Lima (pregunta 28);
 * OT Personas (RF-DP-03) filtra por fecha del curso (pregunta 32).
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
