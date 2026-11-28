import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Último correlativo usado por año (hora de Lima). Una fila por año: el
 * `INSERT ... ON CONFLICT DO UPDATE` sobre ella es atómico, así dos hojas
 * registradas a la vez nunca reciben el mismo número.
 */
@Entity('reclamacion_correlativos')
export class ReclamacionCorrelativo {
  @PrimaryColumn('int')
  anio: number;

  @Column('int')
  ultimo: number;
}
