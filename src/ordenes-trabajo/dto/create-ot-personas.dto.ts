import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { Certificadora, Modalidad } from '../ot.enums.js';

/** Convierte "" en null para los textos opcionales. */
const VacioANull = () => Transform(({ value }: { value: unknown }) => (value === '' ? null : value));

export class CreatePersonaDto {
  @Trim()
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener 8 dígitos' })
  dni: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese los nombres' })
  @MaxLength(120)
  nombres: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Ingrese los apellidos' })
  @MaxLength(120)
  apellidos: string;

  @IsIn([1, 2, 3], { message: 'Seleccione el N° de veces (1ra, 2da o 3ra)' })
  numeroVeces: number;

  @IsBoolean({ message: 'Indique si la persona aprobó' })
  aprobo: boolean;

  @VacioANull()
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comentarios?: string | null;
}

export class CreateOtPersonasDto {
  @IsInt({ message: 'Seleccione la empresa' })
  @IsPositive({ message: 'Seleccione la empresa' })
  empresaId: number;

  @IsInt({ message: 'Seleccione el proyecto' })
  @IsPositive({ message: 'Seleccione el proyecto' })
  proyectoId: number;

  @IsEnum(Modalidad, { message: 'Seleccione la modalidad' })
  modalidad: Modalidad;

  @IsInt({ message: 'Seleccione el curso' })
  @IsPositive({ message: 'Seleccione el curso' })
  cursoId: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha del curso debe tener el formato AAAA-MM-DD' })
  @IsDateString({ strict: true }, { message: 'La fecha del curso no es válida' })
  fechaCurso: string;

  @IsInt({ message: 'Seleccione el instructor' })
  @IsPositive({ message: 'Seleccione el instructor' })
  instructorId: number;

  @IsEnum(Certificadora, { message: 'Seleccione la certificadora' })
  certificadora: Certificadora;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agregue al menos un participante' })
  @ArrayMaxSize(200, { message: 'Una OT puede tener como máximo 200 participantes' })
  @ValidateNested({ each: true })
  @Type(() => CreatePersonaDto)
  personas: CreatePersonaDto[];
}
