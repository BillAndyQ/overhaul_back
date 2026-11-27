import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, ILike, QueryFailedError, Repository } from 'typeorm';
import { OrdenTrabajo } from '../ordenes-trabajo/entities/orden-trabajo.entity.js';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { UpdateEmpresaDto } from './dto/update-empresa.dto.js';
import { Empresa } from './empresa.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Escapa los comodines de LIKE para que se busquen como texto literal. */
const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

const esRucDuplicado = (error: unknown) =>
  error instanceof QueryFailedError && (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION;

@Injectable()
export class EmpresasService {
  constructor(
    @InjectRepository(Empresa)
    private readonly repo: Repository<Empresa>,
  ) {}

  /** Empresas activas para los selectores de las OT; `q` busca por razón social o RUC. */
  findAll(q?: string) {
    const texto = q?.trim() ? escaparLike(q.trim()) : undefined;
    return this.repo.find({
      where: texto
        ? [
            { activa: true, razonSocial: ILike(`%${texto}%`) },
            { activa: true, ruc: ILike(`${texto}%`) },
          ]
        : { activa: true },
      order: { razonSocial: 'ASC' },
      take: 200,
    });
  }

  /** RF-31: listado de la pantalla de Empresas, con la cantidad de OT de cada tipo. */
  async listar(q: string | undefined, estado: 'activas' | 'inactivas' | 'todas', page: number, limit: number) {
    const qb = this.repo.createQueryBuilder('e');
    if (estado !== 'todas') qb.where('e.activa = :activa', { activa: estado === 'activas' });

    const texto = q?.trim();
    if (texto) {
      qb.andWhere(
        new Brackets((w) => {
          w.where('e.razonSocial ILIKE :texto', { texto: `%${escaparLike(texto)}%` });
          if (/^\d+$/.test(texto)) w.orWhere('e.ruc LIKE :ruc', { ruc: `${texto}%` });
        }),
      );
    }

    const [empresas, total] = await qb
      .orderBy('e.razonSocial', 'ASC')
      .addOrderBy('e.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // Cantidad de OT por empresa y tipo, en una sola consulta
    const conteos = empresas.length
      ? await this.repo.manager
          .getRepository(OrdenTrabajo)
          .createQueryBuilder('ot')
          .select('ot.empresaId', 'empresaId')
          .addSelect('ot.tipo', 'tipo')
          .addSelect('COUNT(*)::int', 'cantidad')
          .where('ot.empresaId IN (:...ids)', { ids: empresas.map((e) => e.id) })
          .groupBy('ot.empresaId')
          .addGroupBy('ot.tipo')
          .getRawMany<{ empresaId: number; tipo: TipoOt; cantidad: number }>()
      : [];
    const cantidad = (empresaId: number, tipo: TipoOt) =>
      conteos.find((c) => c.empresaId === empresaId && c.tipo === tipo)?.cantidad ?? 0;

    return {
      data: empresas.map((e) => ({
        id: e.id,
        razonSocial: e.razonSocial,
        ruc: e.ruc,
        activa: e.activa,
        otEquipos: cantidad(e.id, TipoOt.EQUIPOS),
        otPersonas: cantidad(e.id, TipoOt.PERSONAS),
        createdAt: e.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  async create({ razonSocial, ruc }: CreateEmpresaDto) {
    try {
      return await this.repo.save(this.repo.create({ razonSocial, ruc }));
    } catch (error) {
      if (esRucDuplicado(error)) throw new ConflictException('Ya existe una empresa con ese RUC');
      throw error;
    }
  }

  /** RF-31: edita razón social, RUC o estado. Las OT muestran siempre los datos actuales de la empresa. */
  async update(id: number, dto: UpdateEmpresaDto) {
    const empresa = await this.repo.findOneBy({ id });
    if (!empresa) throw new NotFoundException('La empresa no existe');

    if (dto.razonSocial !== undefined) empresa.razonSocial = dto.razonSocial;
    if (dto.ruc !== undefined) empresa.ruc = dto.ruc;
    if (dto.activa !== undefined) empresa.activa = dto.activa;

    try {
      return await this.repo.save(empresa);
    } catch (error) {
      if (esRucDuplicado(error)) throw new ConflictException('Ya existe otra empresa con ese RUC');
      throw error;
    }
  }
}
