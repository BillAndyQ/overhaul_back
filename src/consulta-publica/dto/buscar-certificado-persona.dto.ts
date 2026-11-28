import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

const texto = (mayusculas: boolean) =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const limpio = value.replace(/\s+/g, '');
    return mayusculas ? limpio.toUpperCase() : limpio;
  });

/** Consulta pública del certificado de una persona: DNI y código de certificado, los dos. */
export class BuscarCertificadoPersonaDto {
  @texto(false)
  @IsString({ message: 'Ingrese el DNI' })
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener 8 dígitos' })
  dni: string;

  @texto(true)
  @IsString({ message: 'Ingrese el código del certificado' })
  @Matches(/^[A-Z0-9-]{1,30}$/, { message: 'El código del certificado no es válido' })
  codigo: string;
}
