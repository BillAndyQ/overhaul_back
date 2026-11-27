import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Catálogo mínimo de empresas (RF-07). El RF-31 le agregará pantalla propia y más campos. */
@Entity('empresas')
export class Empresa {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 200 })
  razonSocial: string;

  @Column({ length: 11, unique: true })
  ruc: string;

  @CreateDateColumn()
  createdAt: Date;
}
