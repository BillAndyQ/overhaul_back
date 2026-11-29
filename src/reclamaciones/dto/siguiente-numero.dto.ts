import { IsIn, IsOptional } from 'class-validator';
import { PROVEEDORES, type Proveedor } from '../reclamacion.enums.js';

/** RF-REC-015: número que tendría la próxima hoja de una empresa (por defecto OVERHAUL). */
export class SiguienteNumeroDto {
  @IsOptional()
  @IsIn(PROVEEDORES, { message: 'Proveedor no válido (OVERHAUL o PREXA)' })
  proveedor?: Proveedor;
}
