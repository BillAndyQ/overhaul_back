import { ConflictException } from '@nestjs/common';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import type { ItemCatalogo } from './catalogo.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Escapa los comodines de LIKE para que se busquen como texto literal. */
const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/** Lógica común de los catálogos simples (listar activos y alta rápida). */
export class CatalogoService {
  constructor(
    private readonly repo: Repository<ItemCatalogo>,
    /** Ej.: "Ya existe un proyecto con ese nombre" */
    private readonly mensajeDuplicado: string,
  ) {}

  findAll(q?: string) {
    const texto = q?.trim();
    return this.repo.find({
      where: { activo: true, ...(texto ? { nombre: ILike(`%${escaparLike(texto)}%`) } : {}) },
      order: { nombre: 'ASC' },
      take: 500,
    });
  }

  async create(nombre: string) {
    // Sin distinguir mayúsculas: "Yanacocha" y "YANACOCHA" son el mismo proyecto
    const existente = await this.repo.findOneBy({ nombre: ILike(escaparLike(nombre)) });
    if (existente) throw new ConflictException(this.mensajeDuplicado);
    try {
      return await this.repo.save(this.repo.create({ nombre }));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(this.mensajeDuplicado);
      }
      throw error;
    }
  }
}
