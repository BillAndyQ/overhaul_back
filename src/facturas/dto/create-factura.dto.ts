import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { Moneda } from '../calculo-factura.js';

/** Convierte "" en null para los textos opcionales. */
const VacioANull = () => Transform(({ value }: { value: unknown }) => (value === '' ? null : value));

/** Línea del detalle: un equipo (OT de Equipos) o una persona (OT de Personas) con su monto sin IGV. */
export class CreateFacturaItemDto {
  @IsOptional()
  @IsUUID('all', { message: 'Equipo no válido' })
  otEquipoId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Participante no válido' })
  otPersonaId?: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto debe ser un número con hasta 2 decimales' })
  @IsPositive({ message: 'El monto debe ser mayor que cero' })
  @Max(999_999_999.99, { message: 'El monto es demasiado grande' })
  monto: number;
}

/** RF-24 a RF-27: registrar una factura de una OT con su detalle. */
export class CreateFacturaDto {
  // Se guarda en mayúsculas y sin espacios: el N° de factura es único
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9-]{0,29}$/, {
    message: 'Ingrese el N° de factura (letras, números y guiones; máximo 30 caracteres)',
  })
  numero: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha de factura debe tener el formato AAAA-MM-DD' })
  @IsDateString({ strict: true }, { message: 'La fecha de factura no es válida' })
  fecha: string;

  @IsUUID('all', { message: 'Seleccione la OT' })
  otId: string;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  numeroServicio?: string | null;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  numeroCotizacion?: string | null;

  @IsEnum(Moneda, { message: 'Seleccione la moneda (PEN o USD)' })
  moneda: Moneda;

  /** Obligatorio en dólares (se valida en el servicio); en soles se ignora. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'El tipo de cambio debe tener hasta 4 decimales' })
  @IsPositive({ message: 'El tipo de cambio debe ser mayor que cero' })
  @Max(100, { message: 'El tipo de cambio no es válido' })
  tipoCambio?: number | null;

  @IsOptional()
  @IsBoolean()
  facturado?: boolean;

  @IsOptional()
  @IsBoolean()
  pagado?: boolean;

  /** Solo se guarda si la factura tiene detracción. */
  @IsOptional()
  @IsBoolean()
  detraccionPagada?: boolean;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agregue al menos un ítem a la factura' })
  @ArrayMaxSize(200, { message: 'Una factura puede tener como máximo 200 ítems' })
  @ValidateNested({ each: true })
  @Type(() => CreateFacturaItemDto)
  items: CreateFacturaItemDto[];
}
