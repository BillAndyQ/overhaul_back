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
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { OrdenTrabajo } from './orden-trabajo.entity.js';
import type { OtPersonaArchivo } from './ot-persona-archivo.entity.js';

/** Un participante dentro de una OT de Personas (RF-15). */
@Entity('ot_personas')
@Unique(['otId', 'item'])
@Check('CHK_ot_personas_numero_veces', '"numeroVeces" BETWEEN 1 AND 3')
export class OtPersona {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne('OrdenTrabajo', 'personas', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'otId' })
  ot: OrdenTrabajo;

  @Column('uuid')
  otId: string;

  /** Posición del participante en la OT: 1, 2, 3... */
  @Column('int')
  item: number;

  /** Código de certificado (RF-16): OM-MM-AAAA-000001-1. */
  @Column({ length: 30, unique: true })
  codigo: string;

  @Index()
  @Column({ length: 8 })
  dni: string;

  @Column({ length: 120 })
  nombres: string;

  @Column({ length: 120 })
  apellidos: string;

  /** N° de veces que lleva el curso: 1ra, 2da o 3ra. Se sugiere a partir del historial. */
  @Column({ type: 'smallint' })
  numeroVeces: number;

  @Column()
  aprobo: boolean;

  @Column({ type: 'text', nullable: true })
  comentarios: string | null;

  /** RF-18: certificado (PDF o imagen). */
  @OneToMany('OtPersonaArchivo', 'persona')
  archivos: OtPersonaArchivo[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
