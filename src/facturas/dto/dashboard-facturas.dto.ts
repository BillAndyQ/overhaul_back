import { IsEnum, IsOptional } from 'class-validator';
import { PeriodoDashboardDto } from '../../ordenes-trabajo/dto/periodo-dashboard.dto.js';
import { TipoOt } from '../../ordenes-trabajo/ot.enums.js';

/** RF-DF-02: periodo por fecha de factura (inclusivo) y, opcional, el tipo de OT. */
export class DashboardFacturasDto extends PeriodoDashboardDto {
  @IsOptional()
  @IsEnum(TipoOt, { message: 'El tipo de OT debe ser "equipos" o "personas"' })
  tipo?: TipoOt;
}
