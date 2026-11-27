import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/** RF-36: cambio de la propia contraseña. */
export class CambiarPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingrese su contraseña actual' })
  @MaxLength(72)
  actual: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña nueva debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña nueva puede tener como máximo 72 caracteres' })
  nueva: string;
}
