import {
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
import { User } from '../../auth/entities/user.entity.js';
import { Empresa } from '../../empresas/empresa.entity.js';
import { EstadoOt, TipoOt } from '../ot.enums.js';
import { OtEquipo } from './ot-equipo.entity.js';

/**
 * Cabecera de una Orden de Trabajo. La comparten las OT de Equipos y de Personas
 * (columna `tipo`) para que el N° OT sea una sola serie.
 */
@Entity('ordenes_trabajo')
@Index('IDX_ordenes_trabajo_tipo_numero', ['tipo', 'numero'])
export class OrdenTrabajo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Correlativo global (secuencia ot_numero_seq). Nunca se reinicia. */
  @Column({ type: 'int', unique: true })
  numero: number;

  /** N° OT: OM-MM-AAAA-000001 */
  @Column({ length: 20, unique: true })
  codigo: string;

  @Column({ type: 'enum', enum: TipoOt })
  tipo: TipoOt;

  @ManyToOne(() => Empresa, { nullable: false })
  @JoinColumn({ name: 'empresaId' })
  empresa: Empresa;

  @Column()
  empresaId: number;

  @Column({ length: 200 })
  lugar: string;

  @Column({ type: 'text', nullable: true })
  descripcionServicio: string | null;

  @Column({ type: 'enum', enum: EstadoOt, default: EstadoOt.ABIERTA })
  estado: EstadoOt;

  /**
   * Control de edición simultánea: aumenta en cada edición. Si el cliente envía
   * una versión distinta a la actual, otra persona guardó antes y se rechaza.
   */
  @Column({ type: 'int', default: 1 })
  version: number;

  /**
   * Último número de ítem asignado. Los ítems nuevos usan ultimoItem + 1, así un
   * código de equipo eliminado (OM-...-3) nunca se vuelve a usar.
   */
  @Column({ type: 'int', default: 0 })
  ultimoItem: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'creadoPorId' })
  creadoPor: User;

  @Column('uuid')
  creadoPorId: string;

  @OneToMany(() => OtEquipo, (equipo) => equipo.ot, { cascade: ['insert'] })
  equipos: OtEquipo[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
