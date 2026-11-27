import { BadRequestException } from '@nestjs/common';
import { IsDateString, IsOptional, Matches } from 'class-validator';
import { ListOtDto } from './list-ot.dto.js';

const FORMATO = { message: 'La fecha debe tener el formato AAAA-MM-DD' };

/**
 * Listado de OT con periodo opcional (RF-06: tablas resumen del panel y de los dashboards).
 * Equipos filtra por fecha de registro en hora de Lima; Personas, por fecha del curso
 * (igual que sus dashboards). Ambas fechas son inclusivas.
 */
export class ListarOtPeriodoDto extends ListOtDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, FORMATO)
  @IsDateString({ strict: true }, { message: 'La fecha "desde" no es válida' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, FORMATO)
  @IsDateString({ strict: true }, { message: 'La fecha "hasta" no es válida' })
  hasta?: string;
}

/** Rechaza un periodo con "desde" posterior a "hasta" (las fechas AAAA-MM-DD se comparan como texto). */
export function validarPeriodo(desde?: string, hasta?: string) {
  if (desde && hasta && desde > hasta) {
    throw new BadRequestException('La fecha "desde" no puede ser posterior a "hasta"');
  }
}

/**
 * `Raw` de TypeORM entrega la columna sin comillas (`OrdenTrabajo.createdAt`) y PostgreSQL la pasaría
 * a minúsculas: se cita cada parte (`"OrdenTrabajo"."createdAt"`).
 */
export const citarColumna = (columna: string) =>
  columna
    .split('.')
    .map((parte) => `"${parte.replaceAll('"', '')}"`)
    .join('.');
