import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { Role } from '../auth/enums/role.enum.js';
import { Empresa } from '../empresas/empresa.entity.js';
import { generarCodigoItem, generarCodigoOt } from './codigo-ot.js';
import { CreateOtEquiposDto } from './dto/create-ot-equipos.dto.js';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { Certificadora, TipoOt, TipoServicio } from './ot.enums.js';

const usuarioResumen = (u: User) => ({ id: u.id, username: u.username });

@Injectable()
export class OtEquiposService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Datos para los selectores del formulario. */
  async opciones() {
    const inspectores = await this.dataSource.getRepository(User).find({
      where: { role: Role.INSPECTOR, activo: true },
      order: { username: 'ASC' },
    });
    return {
      inspectores: inspectores.map(usuarioResumen),
      certificadoras: Object.values(Certificadora),
      tiposServicio: Object.values(TipoServicio),
    };
  }

  /** RF-07: registra la OT con sus equipos y genera los códigos (RF-08, RF-09). */
  async create(dto: CreateOtEquiposDto, creadoPorId: string) {
    const id = await this.dataSource.transaction(async (manager) => {
      const empresa = await manager.findOneBy(Empresa, { id: dto.empresaId });
      if (!empresa) throw new BadRequestException('La empresa seleccionada no existe');

      const inspectorIds = [...new Set(dto.equipos.map((e) => e.inspectorId))];
      const validos = await manager.countBy(User, { id: In(inspectorIds), role: Role.INSPECTOR, activo: true });
      if (validos !== inspectorIds.length) {
        throw new BadRequestException('Uno o más inspectores no existen o están inactivos');
      }

      // nextval es atómico: dos OT creadas a la vez nunca reciben el mismo número
      const [{ numero }] = await manager.query<{ numero: number }[]>(
        `SELECT nextval('ot_numero_seq')::int AS numero`,
      );
      const codigo = generarCodigoOt(numero, new Date());

      const ot = manager.create(OrdenTrabajo, {
        numero,
        codigo,
        tipo: TipoOt.EQUIPOS,
        empresaId: dto.empresaId,
        lugar: dto.lugar,
        descripcionServicio: dto.descripcionServicio ?? null,
        creadoPorId,
        equipos: dto.equipos.map((equipo, i) =>
          manager.create(OtEquipo, {
            item: i + 1,
            codigo: generarCodigoItem(codigo, i + 1),
            fechaServicio: equipo.fechaServicio,
            inspectorId: equipo.inspectorId,
            certificadora: equipo.certificadora,
            tipoUnidad: equipo.tipoUnidad,
            tipoServicio: equipo.tipoServicio,
            placa: equipo.placa,
            observacion: equipo.observacion ?? null,
            comentarios: equipo.comentarios ?? null,
          }),
        ),
      });
      return (await manager.save(ot)).id;
    });

    return this.findOne(id);
  }

  async findAll(page: number, limit: number) {
    const [ots, total] = await this.dataSource.getRepository(OrdenTrabajo).findAndCount({
      where: { tipo: TipoOt.EQUIPOS },
      relations: { empresa: true },
      order: { numero: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Cantidad de equipos por OT, en una sola consulta
    const conteos = ots.length
      ? await this.dataSource
          .getRepository(OtEquipo)
          .createQueryBuilder('e')
          .select('e.otId', 'otId')
          .addSelect('COUNT(*)::int', 'cantidad')
          .where('e.otId IN (:...ids)', { ids: ots.map((ot) => ot.id) })
          .groupBy('e.otId')
          .getRawMany<{ otId: string; cantidad: number }>()
      : [];
    const cantidadPorOt = new Map(conteos.map((c) => [c.otId, c.cantidad]));

    return {
      data: ots.map((ot) => ({
        id: ot.id,
        codigo: ot.codigo,
        empresa: ot.empresa,
        lugar: ot.lugar,
        estado: ot.estado,
        cantidadEquipos: cantidadPorOt.get(ot.id) ?? 0,
        createdAt: ot.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  async findOne(id: string) {
    const ot = await this.dataSource.getRepository(OrdenTrabajo).findOne({
      where: { id, tipo: TipoOt.EQUIPOS },
      relations: { empresa: true, creadoPor: true, equipos: { inspector: true } },
      order: { equipos: { item: 'ASC' } },
    });
    if (!ot) throw new NotFoundException('La orden de trabajo no existe');

    return {
      id: ot.id,
      codigo: ot.codigo,
      tipo: ot.tipo,
      estado: ot.estado,
      empresa: ot.empresa,
      lugar: ot.lugar,
      descripcionServicio: ot.descripcionServicio,
      creadoPor: usuarioResumen(ot.creadoPor),
      createdAt: ot.createdAt,
      updatedAt: ot.updatedAt,
      equipos: ot.equipos.map((e) => ({
        id: e.id,
        item: e.item,
        codigo: e.codigo,
        fechaServicio: e.fechaServicio,
        inspector: usuarioResumen(e.inspector),
        certificadora: e.certificadora,
        tipoUnidad: e.tipoUnidad,
        tipoServicio: e.tipoServicio,
        placa: e.placa,
        observacion: e.observacion,
        comentarios: e.comentarios,
      })),
    };
  }
}
