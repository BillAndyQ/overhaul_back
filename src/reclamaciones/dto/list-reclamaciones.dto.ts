import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { ListarOtPeriodoDto } from '../../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import {
  ESTADOS_RECLAMACION,
  PROVEEDORES,
  TIPOS_RECLAMO,
  type EstadoReclamacion,
  type Proveedor,
  type TipoReclamo,
} from '../reclamacion.enums.js';

const vacioANulo = ({ value }: { value: unknown }) =>
  value === '' ? undefined : value;

export const ORDENES_RECLAMACION = ['fechaEmision', 'numeroHoja'] as const;
export type OrdenReclamacion = (typeof ORDENES_RECLAMACION)[number];

/**
 * RF-REC-021 a RF-REC-026, RF-REC-029, RF-REC-030: listado administrativo.
 * `desde` / `hasta` (AAAA-MM-DD, inclusivas) filtran por fecha de emisión en hora de Lima;
 * `page` y `limit` vienen de ListOtDto (20 por defecto, máximo 100).
 */
export class ListReclamacionesDto extends ListarOtPeriodoDto {
  /** N° de hoja, nombres y apellidos o N° de documento. */
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Empresa dueña de la hoja (vacío = todas). */
  @IsOptional()
  @Transform(vacioANulo)
  @IsIn(PROVEEDORES, { message: 'Empresa no válida (OVERHAUL o PREXA)' })
  proveedor?: Proveedor;

  @IsOptional()
  @Transform(vacioANulo)
  @IsIn(TIPOS_RECLAMO, { message: 'Tipo no válido (Reclamo o Queja)' })
  tipo?: TipoReclamo;

  @IsOptional()
  @Transform(vacioANulo)
  @IsIn(ESTADOS_RECLAMACION, {
    message: 'Estado no válido (Pendiente o Respondido)',
  })
  estado?: EstadoReclamacion;

  /** Por defecto, fecha de emisión de la más reciente a la más antigua. */
  @IsOptional()
  @Transform(vacioANulo)
  @IsIn(ORDENES_RECLAMACION, {
    message: 'Orden no válido (fechaEmision o numeroHoja)',
  })
  orden: OrdenReclamacion = 'fechaEmision';

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() || undefined : value,
  )
  @IsIn(['asc', 'desc'], { message: 'Sentido no válido (asc o desc)' })
  sentido: 'asc' | 'desc' = 'desc';
}
