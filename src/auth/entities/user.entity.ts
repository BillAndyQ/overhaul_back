import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Role } from '../enums/role.enum.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  // No se devuelve en las consultas salvo que se pida explícitamente
  @Column({ select: false })
  password: string;

  @Column({ type: 'enum', enum: Role })
  role: Role;

  // Un usuario desactivado no puede iniciar sesión
  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
