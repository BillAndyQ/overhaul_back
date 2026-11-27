import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';
import { CreateEquipoDto, CreateOtEquiposDto } from './create-ot-equipos.dto.js';

/** Equipo en la edición: con `id` se actualiza; sin `id` es un equipo nuevo. */
export class UpdateEquipoDto extends CreateEquipoDto {
  @IsOptional()
  @IsUUID('all', { message: 'Equipo no válido' })
  id?: string;
}

/**
 * RF-10: estado completo de la OT tras la edición (empresa, lugar, descripción y equipos).
 * Los equipos existentes que no vengan en la lista se eliminan.
 */
export class UpdateOtEquiposDto extends OmitType(CreateOtEquiposDto, ['equipos'] as const) {
  /** Versión que el usuario tenía al abrir el formulario (control de edición simultánea). */
  @IsInt()
  @Min(1)
  version: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'La OT debe tener al menos un equipo' })
  @ArrayMaxSize(100, { message: 'Una OT puede tener como máximo 100 equipos' })
  @ValidateNested({ each: true })
  @Type(() => UpdateEquipoDto)
  equipos: UpdateEquipoDto[];
}
