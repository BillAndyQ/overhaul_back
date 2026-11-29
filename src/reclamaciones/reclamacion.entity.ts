import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { numerico } from '../facturas/numerico.transformer.js';
import {
  ESTADOS_RECLAMACION,
  PROVEEDORES,
  TIPOS_CONSUMO,
  TIPOS_DOCUMENTO,
  TIPOS_RECLAMO,
  type EstadoReclamacion,
  type Proveedor,
  type TipoConsumo,
  type TipoDocumento,
  type TipoReclamo,
} from './reclamacion.enums.js';

/** Hoja del Libro de Reclamaciones: una fila es una hoja completa (consumidor, bien, detalle y respuesta). */
@Entity('reclamaciones')
export class Reclamacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Empresa dueña del Libro (CL-05 de PREXA). Las hojas anteriores son de OVERHAUL. */
  @Index()
  @Column({
    type: 'enum',
    enum: PROVEEDORES,
    enumName: 'reclamaciones_proveedor_enum',
    default: 'OVERHAUL',
  })
  proveedor: Proveedor;

  /** LR-AAAA-000001 (OVERHAUL) o LR-PX-AAAA-000001 (PREXA) (RF-REC-012). */
  @Column({ length: 20, unique: true })
  numeroHoja: string;

  /**
   * Con zona horaria (a diferencia de createdAt): el instante es el mismo sin importar la zona del
   * servidor, y los filtros y el plazo se calculan en hora de Lima.
   */
  @Index()
  @Column({ type: 'timestamptz' })
  fechaEmision: Date;

  // 1. Identificación del consumidor
  @Column({ length: 150 })
  nombres: string;

  @Column({ length: 150 })
  apellidos: string;

  @Column({
    type: 'enum',
    enum: TIPOS_DOCUMENTO,
    enumName: 'reclamaciones_tipo_documento_enum',
  })
  tipoDocumento: TipoDocumento;

  @Index()
  @Column({ length: 20 })
  numeroDocumento: string;

  @Column({ length: 20 })
  celular: string;

  @Column({ length: 255 })
  correo: string;

  @Column({ length: 100 })
  departamento: string;

  @Column({ length: 100 })
  provincia: string;

  @Column({ length: 100 })
  distrito: string;

  @Column({ length: 255 })
  direccion: string;

  @Column({ length: 255 })
  referencia: string;

  @Column()
  menorEdad: boolean;

  /** Solo si es menor de edad. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  apoderadoNombre: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  apoderadoDocumento: string | null;

  // 2. Bien contratado
  @Column({
    type: 'enum',
    enum: TIPOS_CONSUMO,
    enumName: 'reclamaciones_tipo_consumo_enum',
  })
  tipoConsumo: TipoConsumo;

  /** CL-06: opcional (el Reglamento no lo exige; sin boleta también se puede reclamar). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  numeroPedido: string | null;

  @Column({ type: 'date' })
  fechaIncidente: string;

  /** CL-06: opcional. */
  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numerico,
  })
  monto: number | null;

  @Column({ type: 'text' })
  descripcionBien: string;

  // 3. Detalle
  @Index()
  @Column({
    type: 'enum',
    enum: TIPOS_RECLAMO,
    enumName: 'reclamaciones_tipo_reclamo_enum',
  })
  tipoReclamo: TipoReclamo;

  @Column({ type: 'text' })
  detalle: string;

  @Column({ type: 'text' })
  pedido: string;

  @Column()
  conformidad: boolean;

  /**
   * CL-02 (Ley 29733): el consumidor aceptó la política de privacidad al enviar la hoja.
   * Las hojas anteriores a este cambio quedan en false: no hubo consentimiento registrado.
   */
  @Column({ default: false })
  aceptaPrivacidad: boolean;

  /** Versión (fecha AAAA-MM-DD) de la política de privacidad que aceptó; null en hojas anteriores. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  versionPoliticaPrivacidad: string | null;

  /** CL-03: autorización opcional para contactarlo después y evaluar la atención del reclamo. */
  @Column({ default: false })
  autorizaEncuesta: boolean;

  // 4. Respuesta del proveedor
  @Column({ type: 'text', nullable: true })
  observacionesProveedor: string | null;

  /** RF-REC-018: fecha de la última respuesta (se actualiza al corregirla). */
  @Column({ type: 'timestamptz', nullable: true })
  fechaRespuesta: Date | null;

  /** Usuario que registró o corrigió la respuesta por última vez. */
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'respondidoPorId' })
  respondidoPor: User | null;

  @Column({ type: 'uuid', nullable: true })
  respondidoPorId: string | null;

  /** Control de edición simultánea de la respuesta: 409 si otra persona guardó antes (como en las OT). */
  @Column({ type: 'int', default: 1 })
  version: number;

  @Index()
  @Column({
    type: 'enum',
    enum: ESTADOS_RECLAMACION,
    enumName: 'reclamaciones_estado_enum',
    default: 'Pendiente',
  })
  estado: EstadoReclamacion;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
