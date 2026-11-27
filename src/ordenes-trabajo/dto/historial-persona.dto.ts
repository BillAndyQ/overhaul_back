import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive, IsUUID, Matches } from 'class-validator';

/** Consulta para sugerir el N° de veces y completar nombres a partir del DNI. */
export class HistorialPersonaDto {
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener 8 dígitos' })
  dni: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  cursoId?: number;

  /** En la edición: no contar la OT que se está editando. */
  @IsOptional()
  @IsUUID('all')
  excluirOtId?: string;
}
