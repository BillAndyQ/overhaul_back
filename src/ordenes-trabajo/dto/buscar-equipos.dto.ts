import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { ListOtDto } from './list-ot.dto.js';

/** RF-13: búsqueda de equipos por placa, empresa, RUC o N° OT. */
export class BuscarEquiposDto extends ListOtDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
