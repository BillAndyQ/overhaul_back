import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsUUID, Min, ValidateNested } from 'class-validator';
import { CreateOtPersonasDto, CreatePersonaDto } from './create-ot-personas.dto.js';

/** Participante en la edición: con `id` se actualiza; sin `id` es nuevo. */
export class UpdatePersonaDto extends CreatePersonaDto {
  @IsOptional()
  @IsUUID('all', { message: 'Participante no válido' })
  id?: string;
}

/** Estado completo de la OT tras la edición. Los participantes que no vengan se eliminan. */
export class UpdateOtPersonasDto extends OmitType(CreateOtPersonasDto, ['personas'] as const) {
  /** Versión que el usuario tenía al abrir el formulario (control de edición simultánea). */
  @IsInt()
  @Min(1)
  version: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'La OT debe tener al menos un participante' })
  @ArrayMaxSize(200, { message: 'Una OT puede tener como máximo 200 participantes' })
  @ValidateNested({ each: true })
  @Type(() => UpdatePersonaDto)
  personas: UpdatePersonaDto[];
}
