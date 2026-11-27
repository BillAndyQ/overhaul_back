import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../../auth/entities/user.entity.js';
import { TipoArchivo } from '../ot.enums.js';
import type { OtEquipo } from './ot-equipo.entity.js';

/** RF-11: archivo (PDF o foto) asociado a un equipo de una OT. */
@Entity('ot_equipo_archivos')
// Certificado, informe final e informe de campo: como máximo uno de cada tipo por equipo
@Index('UQ_ot_equipo_archivos_documento', ['equipoId', 'tipo'], { unique: true, where: `"tipo" <> 'foto'` })
export class OtEquipoArchivo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne('OtEquipo', 'archivos', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'equipoId' })
  equipo: OtEquipo;

  @Index()
  @Column('uuid')
  equipoId: string;

  @Column({ type: 'enum', enum: TipoArchivo })
  tipo: TipoArchivo;

  /** Ubicación en el almacenamiento (StorageService). */
  @Column({ length: 300, unique: true })
  clave: string;

  @Column({ length: 255 })
  nombreOriginal: string;

  @Column({ length: 100 })
  mimeType: string;

  /** Tamaño en bytes. */
  @Column('int')
  tamano: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'subidoPorId' })
  subidoPor: User;

  @Column('uuid')
  subidoPorId: string;

  @CreateDateColumn()
  createdAt: Date;
}
