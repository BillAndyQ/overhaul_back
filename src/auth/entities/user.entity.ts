import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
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

  // Un usuario desactivado no puede iniciar sesión y sus sesiones abiertas dejan de valer
  @Column({ default: true })
  activo: boolean;

  /**
   * Aumenta al cambiar o restablecer la contraseña: los tokens emitidos antes llevan la
   * versión anterior y el guard los rechaza (cierra las demás sesiones abiertas).
   */
  @Column({ type: 'int', default: 0 })
  versionSesion: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
