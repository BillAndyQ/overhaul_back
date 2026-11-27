import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { Empresa } from './empresa.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class EmpresasService {
  constructor(
    @InjectRepository(Empresa)
    private readonly repo: Repository<Empresa>,
  ) {}

  /** Lista las empresas; `q` busca por razón social o RUC. */
  findAll(q?: string) {
    // Escapa los comodines de LIKE para que se busquen como texto literal
    const texto = q?.trim().replace(/[\\%_]/g, '\\$&');
    return this.repo.find({
      where: texto ? [{ razonSocial: ILike(`%${texto}%`) }, { ruc: ILike(`${texto}%`) }] : undefined,
      order: { razonSocial: 'ASC' },
      take: 200,
    });
  }

  async create({ razonSocial, ruc }: CreateEmpresaDto) {
    try {
      return await this.repo.save(this.repo.create({ razonSocial, ruc }));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException('Ya existe una empresa con ese RUC');
      }
      throw error;
    }
  }
}
