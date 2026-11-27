import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { IsRuc } from '../ruc.validator.js';

/** RF-31: editar una empresa. Todos los campos son opcionales; se cambian solo los enviados. */
export class UpdateEmpresaDto {
  @Trim()
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese la razón social' })
  @MaxLength(200)
  razonSocial?: string;

  @Trim()
  @IsOptional()
  @IsRuc()
  ruc?: string;

  @IsOptional()
  @IsBoolean({ message: 'Indique si la empresa está activa' })
  activa?: boolean;
}
