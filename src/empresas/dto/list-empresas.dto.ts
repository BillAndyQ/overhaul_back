import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';
import { ListOtDto } from '../../ordenes-trabajo/dto/list-ot.dto.js';

/** RF-31: listado de la pantalla de Empresas. */
export class ListEmpresasDto extends ListOtDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** activas (por defecto), inactivas o todas */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsIn(['activas', 'inactivas', 'todas'], { message: 'Estado no válido' })
  estado?: 'activas' | 'inactivas' | 'todas';
}
