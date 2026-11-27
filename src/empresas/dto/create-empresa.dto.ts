import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { IsRuc } from '../ruc.validator.js';

export class CreateEmpresaDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese la razón social' })
  @MaxLength(200)
  razonSocial: string;

  @Trim()
  @IsRuc()
  ruc: string;
}
