import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Raw } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { Role } from '../auth/enums/role.enum.js';
import { validarEmpresaDeOt } from '../empresas/validar-empresa.js';
import { generarCodigoItem, generarCodigoOt } from './codigo-ot.js';
import { CreateEquipoDto, CreateOtEquiposDto } from './dto/create-ot-equipos.dto.js';
import { citarColumna, validarPeriodo } from './dto/listar-ot-periodo.dto.js';
import { UpdateOtEquiposDto } from './dto/update-ot-equipos.dto.js';
import { FacturaItem } from '../facturas/factura-item.entity.js';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { archivoResumen } from './archivos/ot-equipos-archivos.service.js';
import { OtEquipo } from './entities/ot-equipo.entity.js';
import { OtEquipoArchivo } from './entities/ot-equipo-archivo.entity.js';
import { normalizarNombre, resolverNombre } from './nombre-o-seleccion.js';
import { Certificadora, EstadoOt, TipoArchivo, TipoOt, TipoServicio } from './ot.enums.js';

const usuarioResumen = (u: User) => ({ id: u.id, username: u.username });

/** Inspector de un equipo: id del usuario (si se eligió de la lista) y nombre (siempre). */
const inspectorResumen = (e: OtEquipo) => ({ id: e.inspectorId, nombre: e.inspectorNombre });

/** Campos editables de un equipo, tal como llegan del DTO. */
const datosEquipo = (e: CreateEquipoDto) => ({
  fechaServicio: e.fechaServicio,
  // Ya resueltos por validarReferencias (resolverNombre)
  inspectorId: e.inspectorId ?? null,
  inspectorNombre: e.inspectorNombre!,
  certificadora: e.certificadora,
  tipoUnidad: e.tipoUnidad,
  tipoServicio: e.tipoServicio,
  placa: e.placa,
  observacion: e.observacion ?? null,
  comentarios: e.comentarios ?? null,
});

@Injectable()
export class OtEquiposService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Datos del formulario. Inspector: se elige un usuario inspector o se escribe un nombre; los
   * nombres escritos antes (sin usuario) también se sugieren.
   */
  async opciones() {
    const inspectores = await this.dataSource.getRepository(User).find({
      where: { role: Role.INSPECTOR, activo: true },
      order: { username: 'ASC' },
    });
    const usuarios = new Set(inspectores.map((u) => normalizarNombre(u.username)));
    const escritos = await this.dataSource
      .getRepository(OtEquipo)
      .createQueryBuilder('e')
      .select('DISTINCT e.inspectorNombre', 'nombre')
      .where('e.inspectorId IS NULL')
      .orderBy('nombre', 'ASC')
      .limit(500)
      .getRawMany<{ nombre: string }>();
    return {
      inspectores: inspectores.map(usuarioResumen),
      inspectoresEscritos: escritos.map((e) => e.nombre).filter((n) => !usuarios.has(normalizarNombre(n))),
      certificadoras: Object.values(Certificadora),
      tiposServicio: Object.values(TipoServicio),
    };
  }

  /**
   * Verifica que la empresa exista y esté activa (salvo que sea la que la OT ya tenía) y resuelve
   * el inspector de cada equipo: usuario inspector activo elegido, o nombre escrito (que se vincula
   * si coincide con un usuario). Deja `inspectorId` / `inspectorNombre` resueltos en el DTO.
   */
  private async validarReferencias(
    manager: EntityManager,
    dto: CreateOtEquiposDto | UpdateOtEquiposDto,
    empresaActualId?: number,
  ) {
    await validarEmpresaDeOt(manager, dto.empresaId, empresaActualId);

    const usuarios = await manager.find(User, {
      where: { role: Role.INSPECTOR, activo: true },
      select: { id: true, username: true },
    });
    const opciones = usuarios.map((u) => ({ id: u.id, nombre: u.username }));
    for (const e of dto.equipos) {
      const r = resolverNombre(opciones, { id: e.inspectorId, nombre: e.inspectorNombre }, 'inspector');
      e.inspectorId = r.id;
      e.inspectorNombre = r.nombre;
    }
  }

  /** RF-07: registra la OT con sus equipos y genera los códigos (RF-08, RF-09). */
  async create(dto: CreateOtEquiposDto, creadoPorId: string) {
    const id = await this.dataSource.transaction(async (manager) => {
      await this.validarReferencias(manager, dto);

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
        ultimoItem: dto.equipos.length,
        equipos: dto.equipos.map((equipo, i) =>
          manager.create(OtEquipo, {
            ...datosEquipo(equipo),
            item: i + 1,
            codigo: generarCodigoItem(codigo, i + 1),
          }),
        ),
      });
      return (await manager.save(ot)).id;
    });

    return this.findOne(id);
  }

  /**
   * RF-10: edita la cabecera y los equipos de una OT abierta.
   * - Equipos con `id`: se actualizan. Sin `id`: se agregan con un código nuevo.
   * - Equipos existentes que no vienen en la lista: se eliminan.
   * - Los códigos nunca se reutilizan (se usa ultimoItem, no el máximo actual).
   */
  async update(id: string, dto: UpdateOtEquiposDto) {
    await this.dataSource.transaction(async (manager) => {
      // Bloquea la fila: dos ediciones simultáneas se procesan una tras otra
      const ot = await manager.findOne(OrdenTrabajo, {
        where: { id, tipo: TipoOt.EQUIPOS },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ot) throw new NotFoundException('La orden de trabajo no existe');
      if (ot.estado === EstadoOt.CERRADA) {
        throw new ConflictException('La OT está cerrada y no se puede modificar');
      }
      if (ot.version !== dto.version) {
        throw new ConflictException(
          'Otra persona modificó esta OT mientras usted la editaba. Recargue la página para ver los cambios.',
        );
      }

      await this.validarReferencias(manager, dto, ot.empresaId);

      const existentes = await manager.findBy(OtEquipo, { otId: id });
      const existentesPorId = new Map(existentes.map((e) => [e.id, e]));

      const idsRecibidos = dto.equipos.flatMap((e) => (e.id ? [e.id] : []));
      if (new Set(idsRecibidos).size !== idsRecibidos.length) {
        throw new BadRequestException('Hay equipos repetidos en la lista');
      }
      if (idsRecibidos.some((equipoId) => !existentesPorId.has(equipoId))) {
        throw new BadRequestException('Uno o más equipos no pertenecen a esta OT');
      }

      // Eliminados: un equipo con archivos (certificado, informes, fotos) no se puede quitar
      const eliminar = existentes.filter((e) => !idsRecibidos.includes(e.id));
      if (eliminar.length) {
        const conArchivos = await manager.find(OtEquipoArchivo, {
          where: { equipoId: In(eliminar.map((e) => e.id)) },
          select: { equipoId: true },
        });
        if (conArchivos.length) {
          const codigos = [...new Set(conArchivos.map((a) => existentesPorId.get(a.equipoId)?.codigo))];
          throw new ConflictException(
            `No se puede quitar ${codigos.join(', ')} porque tiene archivos. Elimine primero sus archivos.`,
          );
        }
        // RF-24: tampoco uno que ya está en una factura
        const facturados = await manager.find(FacturaItem, {
          where: { otEquipoId: In(eliminar.map((e) => e.id)) },
          relations: { factura: true },
        });
        if (facturados.length) {
          const detalle = facturados.map((f) => `${existentesPorId.get(f.otEquipoId!)?.codigo} (factura ${f.factura.numero})`);
          throw new ConflictException(`No se puede quitar ${detalle.join(', ')} porque está facturado.`);
        }
        await manager.delete(OtEquipo, { id: In(eliminar.map((e) => e.id)) });
      }

      // Actualizados y nuevos
      let ultimoItem = ot.ultimoItem;
      for (const equipo of dto.equipos) {
        if (equipo.id) {
          await manager.update(OtEquipo, { id: equipo.id }, datosEquipo(equipo));
        } else {
          ultimoItem += 1;
          await manager.insert(OtEquipo, {
            ...datosEquipo(equipo),
            otId: id,
            item: ultimoItem,
            codigo: generarCodigoItem(ot.codigo, ultimoItem),
          });
        }
      }

      await manager.update(
        OrdenTrabajo,
        { id },
        {
          empresaId: dto.empresaId,
          lugar: dto.lugar,
          descripcionServicio: dto.descripcionServicio ?? null,
          ultimoItem,
          version: ot.version + 1,
        },
      );
    });

    return this.findOne(id);
  }

  /**
   * RF-13: busca equipos por placa, empresa (razón social), RUC o N° OT / código de equipo.
   * Un solo texto: se compara contra todos los criterios a la vez.
   */
  async buscarEquipos(q: string | undefined, page: number, limit: number) {
    const qb = this.dataSource
      .getRepository(OtEquipo)
      .createQueryBuilder('e')
      .innerJoinAndSelect('e.ot', 'ot')
      .innerJoinAndSelect('ot.empresa', 'empresa')
      .where('ot.tipo = :tipo', { tipo: TipoOt.EQUIPOS });

    const texto = q?.trim();
    if (texto) {
      // Escapa los comodines de LIKE para que se busquen como texto literal
      const escapar = (s: string) => s.replace(/[\\%_]/g, '\\$&');
      // Placas y códigos se guardan en mayúsculas y sin espacios
      const compacto = escapar(texto.replace(/\s+/g, '').toUpperCase());
      // La placa se compara sin guiones ni espacios: "abc 123", "ABC123" y "abc-123" encuentran "ABC-123"
      const placa = escapar(texto.replace(/[\s-]+/g, '').toUpperCase());
      qb.andWhere(
        new Brackets((w) => {
          w.where(`REPLACE("e"."placa", '-', '') ILIKE :placaSinGuion`, { placaSinGuion: `%${placa}%` })
            .orWhere('empresa.razonSocial ILIKE :texto', { texto: `%${escapar(texto)}%` })
            // El código del equipo empieza con el N° OT: cubre "000002", "OM-11-2026-000002" y "...-000002-1"
            .orWhere('e.codigo ILIKE :compacto', { compacto: `%${compacto}%` });
          if (/^\d+$/.test(compacto)) w.orWhere('empresa.ruc LIKE :ruc', { ruc: `${compacto}%` });
        }),
      );
    }

    const [equipos, total] = await qb
      .orderBy('ot.numero', 'DESC')
      .addOrderBy('e.item', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // Resumen de archivos por equipo (qué documentos tiene y cuántas fotos), en una sola consulta
    const conteos = equipos.length
      ? await this.dataSource
          .getRepository(OtEquipoArchivo)
          .createQueryBuilder('a')
          .select('a.equipoId', 'equipoId')
          .addSelect('a.tipo', 'tipo')
          .addSelect('COUNT(*)::int', 'cantidad')
          .where('a.equipoId IN (:...ids)', { ids: equipos.map((e) => e.id) })
          .groupBy('a.equipoId')
          .addGroupBy('a.tipo')
          .getRawMany<{ equipoId: string; tipo: TipoArchivo; cantidad: number }>()
      : [];
    const cantidad = (equipoId: string, tipo: TipoArchivo) =>
      conteos.find((c) => c.equipoId === equipoId && c.tipo === tipo)?.cantidad ?? 0;

    return {
      data: equipos.map((e) => ({
        id: e.id,
        codigo: e.codigo,
        placa: e.placa,
        tipoServicio: e.tipoServicio,
        tipoUnidad: e.tipoUnidad,
        certificadora: e.certificadora,
        fechaServicio: e.fechaServicio,
        inspector: inspectorResumen(e),
        ot: { id: e.ot.id, codigo: e.ot.codigo, estado: e.ot.estado },
        empresa: { id: e.ot.empresa.id, razonSocial: e.ot.empresa.razonSocial, ruc: e.ot.empresa.ruc },
        archivos: {
          certificado: cantidad(e.id, TipoArchivo.CERTIFICADO) > 0,
          informeFinal: cantidad(e.id, TipoArchivo.INFORME_FINAL) > 0,
          informeCampo: cantidad(e.id, TipoArchivo.INFORME_CAMPO) > 0,
          fotos: cantidad(e.id, TipoArchivo.FOTO),
        },
      })),
      total,
      page,
      limit,
    };
  }

  /** Listado paginado; con `desde`/`hasta`, solo las OT registradas en ese periodo (hora de Lima, RF-06). */
  async findAll(page: number, limit: number, { desde, hasta }: { desde?: string; hasta?: string } = {}) {
    validarPeriodo(desde, hasta);
    // Misma fecha de registro en Lima que el dashboard (sqlFechaRegistroLima)
    const fechaLima = (columna: string) => `((${citarColumna(columna)}::timestamptz) AT TIME ZONE 'America/Lima')::date`;
    const [ots, total] = await this.dataSource.getRepository(OrdenTrabajo).findAndCount({
      where: {
        tipo: TipoOt.EQUIPOS,
        ...((desde || hasta) && {
          createdAt: Raw(
            (columna) =>
              [desde && `${fechaLima(columna)} >= :desde`, hasta && `${fechaLima(columna)} <= :hasta`]
                .filter(Boolean)
                .join(' AND '),
            { desde, hasta },
          ),
        }),
      },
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
      relations: { empresa: true, creadoPor: true, equipos: { archivos: true } },
      order: { equipos: { item: 'ASC', archivos: { createdAt: 'ASC' } } },
    });
    if (!ot) throw new NotFoundException('La orden de trabajo no existe');

    return {
      id: ot.id,
      codigo: ot.codigo,
      tipo: ot.tipo,
      estado: ot.estado,
      version: ot.version,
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
        inspector: inspectorResumen(e),
        certificadora: e.certificadora,
        tipoUnidad: e.tipoUnidad,
        tipoServicio: e.tipoServicio,
        placa: e.placa,
        observacion: e.observacion,
        comentarios: e.comentarios,
        archivos: e.archivos.map(archivoResumen),
      })),
    };
  }
}
