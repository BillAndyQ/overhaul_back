import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Catálogos mínimos de OT Personas (RF-15): solo nombre y si está activo.
 * Las pantallas propias llegan con RF-32 (proyectos), RF-33 (cursos) y RF-34 (instructores).
 * El nombre es único sin distinguir mayúsculas (lo verifica CatalogoService).
 */
export abstract class ItemCatalogo {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 200, unique: true })
  nombre: string;

  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn()
  createdAt: Date;
}

/** RF-19: minera o unidad minera donde se dicta el curso. */
@Entity('proyectos')
export class Proyecto extends ItemCatalogo {}

@Entity('cursos')
export class Curso extends ItemCatalogo {}

@Entity('instructores')
export class Instructor extends ItemCatalogo {}
