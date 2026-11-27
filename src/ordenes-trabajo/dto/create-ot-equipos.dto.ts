import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { Certificadora, TipoServicio } from '../ot.enums.js';

/** Convierte "" en null para los textos opcionales. */
const VacioANull = () => Transform(({ value }: { value: unknown }) => (value === '' ? null : value));

export class CreateEquipoDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha de servicio debe tener el formato AAAA-MM-DD' })
  @IsDateString({ strict: true }, { message: 'La fecha de servicio no es válida' })
  fechaServicio: string;

  /** Usuario inspector elegido de la lista (opcional: también se puede escribir el nombre). */
  @VacioANull()
  @IsOptional()
  @IsUUID('all', { message: 'Inspector no válido' })
  inspectorId?: string | null;

  /** Nombre del inspector (obligatorio si no se elige uno de la lista; lo valida el servicio). */
  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(120, { message: 'El nombre del inspector admite hasta 120 caracteres' })
  inspectorNombre?: string | null;

  @IsEnum(Certificadora, { message: 'Seleccione la certificadora' })
  certificadora: Certificadora;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese el tipo de unidad' })
  @MaxLength(100)
  tipoUnidad: string;

  @IsEnum(TipoServicio, { message: 'Seleccione el tipo de servicio' })
  tipoServicio: TipoServicio;

  // Se guarda en mayúsculas y sin espacios para que la búsqueda por placa sea fiable
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Ingrese la placa' })
  @MaxLength(30)
  placa: string;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  observacion?: string | null;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comentarios?: string | null;
}

export class CreateOtEquiposDto {
  @IsInt({ message: 'Seleccione la empresa' })
  @IsPositive({ message: 'Seleccione la empresa' })
  empresaId: number;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese el lugar' })
  @MaxLength(200)
  lugar: string;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  descripcionServicio?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agregue al menos un equipo' })
  @ArrayMaxSize(100, { message: 'Una OT puede tener como máximo 100 equipos' })
  @ValidateNested({ each: true })
  @Type(() => CreateEquipoDto)
  equipos: CreateEquipoDto[];
}
