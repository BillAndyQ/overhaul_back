import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { OrdenTrabajo } from '../ordenes-trabajo/entities/orden-trabajo.entity.js';
import { Moneda } from './calculo-factura.js';
import type { FacturaItem } from './factura-item.entity.js';
import { numerico } from './numerico.transformer.js';

/**
 * RF-24 a RF-27: factura de una OT (cabecera). El detalle (`FacturaItem`) une cada equipo o persona
 * con su monto. Subtotal, IGV, total y detracción los calcula el servidor (`calcularTotales`).
 */
@Entity('facturas')
@Check('CHK_facturas_tipo_cambio', `"moneda" = 'PEN' OR "tipoCambio" IS NOT NULL`)
export class Factura {
  @PrimaryGeneratedColumn()
  id: number;

  /** N° de factura (p. ej. F001-00000123), en mayúsculas. */
  @Column({ length: 30, unique: true })
  numero: string;

  @Column({ type: 'date' })
  fecha: string;

  @Index()
  @ManyToOne(() => OrdenTrabajo, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'otId' })
  ot: OrdenTrabajo;

  @Column('uuid')
  otId: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  numeroServicio: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  numeroCotizacion: string | null;

  @Column({ type: 'enum', enum: Moneda })
  moneda: Moneda;

  /** Soles por dólar; solo en facturas en USD (para el umbral y el monto de la detracción). */
  @Column({ type: 'numeric', precision: 10, scale: 4, nullable: true, transformer: numerico })
  tipoCambio: number | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numerico })
  subtotal: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numerico })
  igv: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numerico })
  total: number;

  @Column({ default: false })
  aplicaDetraccion: boolean;

  /** % de detracción aplicado al registrar o editar (se guarda para no depender de la configuración actual). */
  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true, transformer: numerico })
  porcentajeDetraccion: number | null;

  /** En soles. */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numerico })
  montoDetraccion: number | null;

  @Column({ default: false })
  facturado: boolean;

  @Column({ default: false })
  pagado: boolean;

  /** Solo tiene sentido si aplica detracción. */
  @Column({ default: false })
  detraccionPagada: boolean;

  /** Control de edición simultánea, como en las OT. */
  @Column({ type: 'int', default: 1 })
  version: number;

  @OneToMany('FacturaItem', (item: FacturaItem) => item.factura, { cascade: ['insert'] })
  items: FacturaItem[];

  // RNF-05: auditoría
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'creadoPorId' })
  creadoPor: User;

  @Column('uuid')
  creadoPorId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'actualizadoPorId' })
  actualizadoPor: User | null;

  @Column({ type: 'uuid', nullable: true })
  actualizadoPorId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
