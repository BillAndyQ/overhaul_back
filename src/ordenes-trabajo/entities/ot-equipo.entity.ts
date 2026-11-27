import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity.js';
import { Certificadora, TipoServicio } from '../ot.enums.js';
import type { OrdenTrabajo } from './orden-trabajo.entity.js';
import type { OtEquipoArchivo } from './ot-equipo-archivo.entity.js';

/** Un equipo dentro de una OT de Equipos. */
@Entity('ot_equipos')
@Unique(['otId', 'item'])
export class OtEquipo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne('OrdenTrabajo', 'equipos', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'otId' })
  ot: OrdenTrabajo;

  @Column('uuid')
  otId: string;

  /** Posición del equipo en la OT: 1, 2, 3... */
  @Column('int')
  item: number;

  /** Código del equipo: OM-MM-AAAA-000001-1. Identifica su certificado e informes. */
  @Column({ length: 30, unique: true })
  codigo: string;

  @Column({ type: 'date' })
  fechaServicio: string;

  /** Usuario inspector, si se eligió de la lista (o el nombre escrito coincide con uno). */
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspectorId' })
  inspector: User | null;

  @Column({ type: 'uuid', nullable: true })
  inspectorId: string | null;

  /** Nombre del inspector: el del usuario elegido o el texto escrito (se guarda siempre). */
  @Column({ length: 120 })
  inspectorNombre: string;

  @Column({ type: 'enum', enum: Certificadora })
  certificadora: Certificadora;

  @Column({ length: 100 })
  tipoUnidad: string;

  @Column({ type: 'enum', enum: TipoServicio })
  tipoServicio: TipoServicio;

  @Index()
  @Column({ length: 30 })
  placa: string;

  @Column({ type: 'text', nullable: true })
  observacion: string | null;

  @Column({ type: 'text', nullable: true })
  comentarios: string | null;

  /** RF-11: certificado, informes y fotos. */
  @OneToMany('OtEquipoArchivo', 'equipo')
  archivos: OtEquipoArchivo[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
