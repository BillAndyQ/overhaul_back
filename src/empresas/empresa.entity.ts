import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** Catálogo de empresas (RF-31): razón social y RUC. El "área" queda por definir (pregunta 18). */
@Entity('empresas')
export class Empresa {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 200 })
  razonSocial: string;

  @Column({ length: 11, unique: true })
  ruc: string;

  /** Una empresa desactivada no se ofrece en OT nuevas; las OT que ya la usan no cambian. */
  @Column({ default: true })
  activa: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
