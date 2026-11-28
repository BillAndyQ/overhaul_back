import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Quita espacios sobrantes; un texto vacío cuenta como no enviado. */
const textoOpcional = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const limpio = value.trim();
    return limpio === '' ? undefined : limpio;
  });

/** Consulta pública de certificados de equipos: RUC y/o placa (al menos uno, lo valida el servicio). */
export class BuscarCertificadosEquiposDto {
  @textoOpcional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{11}$/, { message: 'El RUC debe tener 11 dígitos' })
  ruc?: string;

  @textoOpcional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  placa?: string;
}
