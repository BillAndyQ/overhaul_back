import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { ListOtDto } from '../../ordenes-trabajo/dto/list-ot.dto.js';
import { TipoOt } from '../../ordenes-trabajo/ot.enums.js';

/** RF-28, RF-29: listado de facturas, por tipo de OT y búsqueda por N° de factura o N° OT. */
export class ListFacturasDto extends ListOtDto {
  @IsOptional()
  @IsEnum(TipoOt, { message: 'El tipo de OT debe ser "equipos" o "personas"' })
  tipo?: TipoOt;

  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  q?: string;
}
