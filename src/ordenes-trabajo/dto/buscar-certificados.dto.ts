import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { ListOtDto } from './list-ot.dto.js';

/** RF-21: búsqueda de certificados de personas por DNI, nombre, empresa, RUC o N° OT. */
export class BuscarCertificadosDto extends ListOtDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
