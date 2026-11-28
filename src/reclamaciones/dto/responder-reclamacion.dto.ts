import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';

/** RF-REC-016 a RF-REC-018: registrar o corregir la respuesta del proveedor. */
export class ResponderReclamacionDto {
  @Trim()
  @IsString({ message: 'Ingrese las observaciones y acciones adoptadas' })
  @IsNotEmpty({ message: 'Ingrese las observaciones y acciones adoptadas' })
  @MaxLength(5000, { message: 'Máximo 5000 caracteres' })
  observacionesProveedor: string;

  /** Versión que el usuario tenía al abrir la reclamación (control de edición simultánea). */
  @IsInt({ message: 'Versión no válida' })
  @Min(1)
  version: number;
}
