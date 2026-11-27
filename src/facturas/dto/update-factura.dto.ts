import { OmitType } from '@nestjs/mapped-types';
import { IsInt, Min } from 'class-validator';
import { CreateFacturaDto } from './create-factura.dto.js';

/** Estado completo de la factura tras la edición. La OT no cambia; el detalle se reemplaza. */
export class UpdateFacturaDto extends OmitType(CreateFacturaDto, ['otId'] as const) {
  /** Versión que el usuario tenía al abrir el formulario (control de edición simultánea). */
  @IsInt()
  @Min(1)
  version: number;
}
