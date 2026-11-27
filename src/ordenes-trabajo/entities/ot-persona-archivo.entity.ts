import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { User } from '../../auth/entities/user.entity.js';
import { TipoArchivoPersona } from '../ot.enums.js';
import type { OtPersona } from './ot-persona.entity.js';

/** RF-18: archivo de una persona de una OT de Personas (hoy, solo su certificado). */
@Entity('ot_persona_archivos')
// Un archivo de cada tipo por persona: subir otro lo reemplaza
@Unique('UQ_ot_persona_archivos_persona_tipo', ['personaId', 'tipo'])
export class OtPersonaArchivo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne('OtPersona', 'archivos', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'personaId' })
  persona: OtPersona;

  // El UNIQUE (personaId, tipo) ya sirve de índice para buscar por persona
  @Column('uuid')
  personaId: string;

  @Column({ type: 'enum', enum: TipoArchivoPersona })
  tipo: TipoArchivoPersona;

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
