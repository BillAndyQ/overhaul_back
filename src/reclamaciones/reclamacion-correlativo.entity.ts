import { Column, Entity, PrimaryColumn } from 'typeorm';
import { PROVEEDORES, type Proveedor } from './reclamacion.enums.js';

/**
 * Último correlativo usado por empresa y año (hora de Lima). Una fila por empresa y año: el
 * `INSERT ... ON CONFLICT DO UPDATE` sobre ella es atómico, así dos hojas registradas a la vez
 * nunca reciben el mismo número.
 */
@Entity('reclamacion_correlativos')
export class ReclamacionCorrelativo {
  @PrimaryColumn({
    type: 'enum',
    enum: PROVEEDORES,
    enumName: 'reclamaciones_proveedor_enum',
    default: 'OVERHAUL',
  })
  proveedor: Proveedor;

  @PrimaryColumn('int')
  anio: number;

  @Column('int')
  ultimo: number;
}
