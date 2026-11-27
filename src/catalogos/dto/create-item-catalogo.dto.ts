import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';

export class CreateItemCatalogoDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese el nombre' })
  @MaxLength(200)
  nombre: string;
}
