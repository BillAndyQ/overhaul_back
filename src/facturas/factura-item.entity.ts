import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { OtEquipo } from '../ordenes-trabajo/entities/ot-equipo.entity.js';
import { OtPersona } from '../ordenes-trabajo/entities/ot-persona.entity.js';
import type { Factura } from './factura.entity.js';
import { numerico } from './numerico.transformer.js';

/**
 * Detalle de factura: un equipo o una persona de la OT de la factura (RN-04, RN-05) con su monto.
 * Pregunta 12: un equipo o persona solo puede estar en una factura (UNIQUE).
 */
@Entity('factura_items')
@Check(
  'CHK_factura_items_un_item',
  `("otEquipoId" IS NOT NULL AND "otPersonaId" IS NULL) OR ("otEquipoId" IS NULL AND "otPersonaId" IS NOT NULL)`,
)
@Check('CHK_factura_items_monto', `"monto" > 0`)
export class FacturaItem {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne('Factura', (factura: Factura) => factura.items, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'facturaId' })
  factura: Factura;

  @Index()
  @Column()
  facturaId: number;

  @ManyToOne(() => OtEquipo, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'otEquipoId' })
  otEquipo: OtEquipo | null;

  @Column({ type: 'uuid', nullable: true, unique: true })
  otEquipoId: string | null;

  @ManyToOne(() => OtPersona, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'otPersonaId' })
  otPersona: OtPersona | null;

  @Column({ type: 'uuid', nullable: true, unique: true })
  otPersonaId: string | null;

  /** Monto sin IGV, en la moneda de la factura. */
  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numerico })
  monto: number;
}
