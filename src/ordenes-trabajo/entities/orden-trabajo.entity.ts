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
import { User } from '../../auth/entities/user.entity.js';
import { Empresa } from '../../empresas/empresa.entity.js';
import { Curso, Instructor, Proyecto } from '../../catalogos/catalogo.entity.js';
import { Certificadora, EstadoOt, Modalidad, TipoOt } from '../ot.enums.js';
import { OtEquipo } from './ot-equipo.entity.js';
import { OtPersona } from './ot-persona.entity.js';

/**
 * Cabecera de una Orden de Trabajo. La comparten las OT de Equipos y de Personas
 * (columna `tipo`) para que el N° OT sea una sola serie.
 *
 * Campos por tipo: `lugar` es de Equipos; proyecto, modalidad, curso, fecha del curso,
 * instructor y certificadora son de Personas. El CHECK exige los de cada tipo.
 */
@Entity('ordenes_trabajo')
@Index('IDX_ordenes_trabajo_tipo_numero', ['tipo', 'numero'])
@Check(
  'CHK_ordenes_trabajo_campos_por_tipo',
  `("tipo" = 'equipos' AND "lugar" IS NOT NULL) OR ("tipo" = 'personas' AND "proyectoId" IS NOT NULL AND "modalidad" IS NOT NULL AND "cursoId" IS NOT NULL AND "fechaCurso" IS NOT NULL AND "instructorNombre" IS NOT NULL AND "certificadora" IS NOT NULL)`,
)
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

  /** Solo OT de Equipos. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  lugar: string | null;

  @Column({ type: 'text', nullable: true })
  descripcionServicio: string | null;

  // --- Solo OT de Personas (RF-15) ---

  /** RF-19: minera o unidad minera. */
  @ManyToOne(() => Proyecto, { nullable: true })
  @JoinColumn({ name: 'proyectoId' })
  proyecto: Proyecto | null;

  @Column({ type: 'int', nullable: true })
  proyectoId: number | null;

  @Column({ type: 'enum', enum: Modalidad, nullable: true })
  modalidad: Modalidad | null;

  @ManyToOne(() => Curso, { nullable: true })
  @JoinColumn({ name: 'cursoId' })
  curso: Curso | null;

  @Index()
  @Column({ type: 'int', nullable: true })
  cursoId: number | null;

  @Column({ type: 'date', nullable: true })
  fechaCurso: string | null;

  @ManyToOne(() => Instructor, { nullable: true })
  @JoinColumn({ name: 'instructorId' })
  instructor: Instructor | null;

  @Column({ type: 'int', nullable: true })
  instructorId: number | null;

  /** Nombre del instructor: el del catálogo elegido o el texto escrito (siempre en OT Personas). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  instructorNombre: string | null;

  @Column({ type: 'enum', enum: Certificadora, nullable: true })
  certificadora: Certificadora | null;

  // ---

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

  @OneToMany(() => OtPersona, (persona) => persona.ot, { cascade: ['insert'] })
  personas: OtPersona[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
