import { IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/trim.transform.js';

/** N° OT completo (OM-11-2026-000001) o su correlativo (000001 o 1). */
export class ItemsOtDto {
  @Trim()
  @IsString()
  @MinLength(1, { message: 'Ingrese el N° de OT' })
  @MaxLength(30)
  ot: string;
}
