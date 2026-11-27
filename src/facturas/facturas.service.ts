import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Not } from 'typeorm';
import { OrdenTrabajo } from '../ordenes-trabajo/entities/orden-trabajo.entity.js';
import { OtEquipo } from '../ordenes-trabajo/entities/ot-equipo.entity.js';
import { OtPersona } from '../ordenes-trabajo/entities/ot-persona.entity.js';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { calcularTotales, Moneda } from './calculo-factura.js';
import { CreateFacturaDto, CreateFacturaItemDto } from './dto/create-factura.dto.js';
import { UpdateFacturaDto } from './dto/update-factura.dto.js';
import { FacturaItem } from './factura-item.entity.js';
import { Factura } from './factura.entity.js';
import { FACTURACION } from './facturacion.config.js';

/** Datos de la cabecera que llegan al crear o editar (sin OT ni versión). */
type DatosFactura = Omit<CreateFacturaDto, 'otId'>;

@Injectable()
export class FacturasService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Parámetros que el formulario usa para calcular en pantalla lo mismo que el servidor. */
  parametros() {
    return FACTURACION;
  }

  /**
   * Para el formulario: la OT (por N° completo o correlativo) con sus equipos o personas y,
   * si ya están en una factura, cuál (pregunta 12: un ítem solo puede estar en una factura).
   */
  async itemsDeOt(ot: string) {
    const texto = ot.trim().toUpperCase();
    const correlativo = /^\d{1,9}$/.test(texto) ? Number(texto) : null;
    const orden = await this.dataSource.getRepository(OrdenTrabajo).findOne({
      where: correlativo !== null ? { numero: correlativo } : { codigo: texto },
      relations: { empresa: true, curso: true },
    });
    if (!orden) throw new NotFoundException(`No existe la OT "${ot}"`);
    return { ot: otResumen(orden), items: await this.itemsConFactura(this.dataSource.manager, orden) };
  }

  async create(dto: CreateFacturaDto, userId: string) {
    const id = await this.dataSource.transaction(async (manager) => {
      const ot = await manager.findOne(OrdenTrabajo, { where: { id: dto.otId } });
      if (!ot) throw new BadRequestException('La OT seleccionada no existe');
      // Pregunta 15: se puede facturar una OT abierta o cerrada
      await this.validarNumeroUnico(manager, dto.numero);
      await this.validarItems(manager, ot, dto.items);

      const factura = await manager.save(
        manager.create(Factura, {
          ...datosCabecera(dto),
          otId: ot.id,
          creadoPorId: userId,
          items: dto.items.map((item) => itemEntidad(ot.tipo, item)),
        }),
      );
      return factura.id;
    });
    return this.findOne(id);
  }

  /** RF-28, RF-29: listado con N° OT, filtrable por tipo de OT y por N° de factura o N° OT. */
  async findAll(page: number, limit: number, tipo?: TipoOt, q?: string) {
    const qb = this.dataSource
      .getRepository(Factura)
      .createQueryBuilder('f')
      .innerJoinAndSelect('f.ot', 'ot')
      .innerJoinAndSelect('ot.empresa', 'empresa')
      .orderBy('f.fecha', 'DESC')
      .addOrderBy('f.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (tipo) qb.andWhere('ot.tipo = :tipo', { tipo });
    if (q) {
      const patron = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`).toUpperCase()}%`;
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('f.numero LIKE :patron', { patron })
            .orWhere('ot.codigo LIKE :patron', { patron })
            .orWhere('UPPER(empresa.razonSocial) LIKE :patron', { patron })
            .orWhere('empresa.ruc LIKE :patron', { patron }),
        ),
      );
    }
    const [facturas, total] = await qb.getManyAndCount();

    // Cantidad de ítems por factura, en una sola consulta
    const conteos = facturas.length
      ? await this.dataSource
          .getRepository(FacturaItem)
          .createQueryBuilder('i')
          .select('i.facturaId', 'facturaId')
          .addSelect('COUNT(*)::int', 'cantidad')
          .where('i.facturaId IN (:...ids)', { ids: facturas.map((f) => f.id) })
          .groupBy('i.facturaId')
          .getRawMany<{ facturaId: number; cantidad: number }>()
      : [];
    const cantidadPorFactura = new Map(conteos.map((c) => [c.facturaId, c.cantidad]));

    return {
      data: facturas.map((f) => ({
        ...cabeceraRespuesta(f),
        ot: otResumen(f.ot),
        cantidadItems: cantidadPorFactura.get(f.id) ?? 0,
      })),
      total,
      page,
      limit,
    };
  }

  async findOne(id: number) {
    const f = await this.dataSource.getRepository(Factura).findOne({
      where: { id },
      relations: {
        ot: { empresa: true, curso: true },
        items: { otEquipo: true, otPersona: true },
        creadoPor: true,
        actualizadoPor: true,
      },
    });
    if (!f) throw new NotFoundException('La factura no existe');

    const items = [...f.items].sort((a, b) => (a.otEquipo ?? a.otPersona)!.item - (b.otEquipo ?? b.otPersona)!.item);
    return {
      ...cabeceraRespuesta(f),
      version: f.version,
      ot: otResumen(f.ot),
      items: items.map((i) => ({ ...descripcionItem(i.otEquipo, i.otPersona), monto: i.monto })),
      creadoPor: { id: f.creadoPor.id, username: f.creadoPor.username },
      actualizadoPor: f.actualizadoPor ? { id: f.actualizadoPor.id, username: f.actualizadoPor.username } : null,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
    };
  }

  /** Edición: cabecera y detalle completos (los ítems que no vengan se quitan de la factura). */
  async update(id: number, dto: UpdateFacturaDto, userId: string) {
    await this.dataSource.transaction(async (manager) => {
      const factura = await manager.findOne(Factura, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!factura) throw new NotFoundException('La factura no existe');
      if (factura.version !== dto.version) {
        throw new ConflictException(
          'Otra persona modificó esta factura mientras usted la editaba. Recargue la página para ver los cambios.',
        );
      }
      const ot = await manager.findOneOrFail(OrdenTrabajo, { where: { id: factura.otId } });
      await this.validarNumeroUnico(manager, dto.numero, id);
      await this.validarItems(manager, ot, dto.items, id);

      await manager.delete(FacturaItem, { facturaId: id });
      await manager.insert(
        FacturaItem,
        dto.items.map((item) => ({ ...itemEntidad(ot.tipo, item), facturaId: id })),
      );
      await manager.update(
        Factura,
        { id },
        { ...datosCabecera(dto), actualizadoPorId: userId, version: factura.version + 1 },
      );
    });
    return this.findOne(id);
  }

  private async validarNumeroUnico(manager: EntityManager, numero: string, excluirId?: number) {
    const existe = await manager.existsBy(Factura, {
      numero,
      ...(excluirId !== undefined && { id: Not(excluirId) }),
    });
    if (existe) throw new ConflictException(`Ya existe la factura ${numero}`);
  }

  /**
   * RN-04 / RN-05: cada ítem es un equipo (OT de Equipos) o una persona (OT de Personas) de la OT de
   * la factura, sin repetirse. Pregunta 12: no puede estar ya en otra factura.
   */
  private async validarItems(
    manager: EntityManager,
    ot: OrdenTrabajo,
    items: CreateFacturaItemDto[],
    facturaId?: number,
  ) {
    const esEquipos = ot.tipo === TipoOt.EQUIPOS;
    const ids = items.map((i) => (esEquipos ? i.otEquipoId : i.otPersonaId));
    if (items.some((i) => (esEquipos ? i.otPersonaId : i.otEquipoId)) || ids.some((itemId) => !itemId)) {
      throw new BadRequestException(
        esEquipos
          ? 'Una factura de una OT de Equipos solo puede incluir equipos'
          : 'Una factura de una OT de Personas solo puede incluir participantes',
      );
    }
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Hay ítems repetidos en la factura');

    const deLaOt = esEquipos
      ? await manager.countBy(OtEquipo, { otId: ot.id, id: In(ids) })
      : await manager.countBy(OtPersona, { otId: ot.id, id: In(ids) });
    if (deLaOt !== ids.length) {
      throw new BadRequestException(
        `Todos los ${esEquipos ? 'equipos' : 'participantes'} deben ser de la OT ${ot.codigo}`,
      );
    }

    const yaFacturados = await manager.find(FacturaItem, {
      where: {
        ...(esEquipos ? { otEquipoId: In(ids) } : { otPersonaId: In(ids) }),
        ...(facturaId !== undefined && { facturaId: Not(facturaId) }),
      },
      relations: { factura: true, otEquipo: true, otPersona: true },
    });
    if (yaFacturados.length) {
      const detalle = yaFacturados
        .map((i) => `${(i.otEquipo ?? i.otPersona)!.codigo} (factura ${i.factura.numero})`)
        .join(', ');
      throw new ConflictException(`Ya están facturados: ${detalle}`);
    }
  }

  /** Equipos o personas de la OT, en orden, con la factura en la que están (si alguna). */
  private async itemsConFactura(manager: EntityManager, ot: OrdenTrabajo) {
    const esEquipos = ot.tipo === TipoOt.EQUIPOS;
    const lista: Array<OtEquipo | OtPersona> = esEquipos
      ? await manager.find(OtEquipo, { where: { otId: ot.id }, order: { item: 'ASC' } })
      : await manager.find(OtPersona, { where: { otId: ot.id }, order: { item: 'ASC' } });
    const facturados = lista.length
      ? await manager.find(FacturaItem, {
          where: esEquipos ? { otEquipoId: In(lista.map((i) => i.id)) } : { otPersonaId: In(lista.map((i) => i.id)) },
          relations: { factura: true },
        })
      : [];
    const facturaPorItem = new Map(
      facturados.map((f) => [f.otEquipoId ?? f.otPersonaId, { id: f.factura.id, numero: f.factura.numero }]),
    );
    return lista.map((item) => ({
      ...(esEquipos ? descripcionItem(item as OtEquipo, null) : descripcionItem(null, item as OtPersona)),
      factura: facturaPorItem.get(item.id) ?? null,
    }));
  }
}

/** Cabecera calculada a partir de lo que envió el usuario (RF-25, RF-26, RF-27). */
function datosCabecera(dto: DatosFactura) {
  const tipoCambio = dto.moneda === Moneda.USD ? (dto.tipoCambio ?? null) : null;
  if (dto.moneda === Moneda.USD && !tipoCambio) {
    throw new BadRequestException('Ingrese el tipo de cambio de la factura en dólares');
  }
  const t = calcularTotales(
    dto.items.map((i) => i.monto),
    dto.moneda,
    tipoCambio,
  );
  return {
    numero: dto.numero,
    fecha: dto.fecha,
    numeroServicio: dto.numeroServicio ?? null,
    numeroCotizacion: dto.numeroCotizacion ?? null,
    moneda: dto.moneda,
    tipoCambio,
    subtotal: t.subtotal,
    igv: t.igv,
    total: t.total,
    aplicaDetraccion: t.aplicaDetraccion,
    porcentajeDetraccion: t.porcentajeDetraccion,
    montoDetraccion: t.montoDetraccion,
    facturado: dto.facturado ?? false,
    pagado: dto.pagado ?? false,
    detraccionPagada: t.aplicaDetraccion ? (dto.detraccionPagada ?? false) : false,
  };
}

function itemEntidad(tipo: TipoOt, item: CreateFacturaItemDto) {
  return {
    otEquipoId: tipo === TipoOt.EQUIPOS ? item.otEquipoId! : null,
    otPersonaId: tipo === TipoOt.PERSONAS ? item.otPersonaId! : null,
    monto: item.monto,
  };
}

function cabeceraRespuesta(f: Factura) {
  return {
    id: f.id,
    numero: f.numero,
    fecha: f.fecha,
    numeroServicio: f.numeroServicio,
    numeroCotizacion: f.numeroCotizacion,
    moneda: f.moneda,
    tipoCambio: f.tipoCambio,
    subtotal: f.subtotal,
    igv: f.igv,
    total: f.total,
    aplicaDetraccion: f.aplicaDetraccion,
    porcentajeDetraccion: f.porcentajeDetraccion,
    montoDetraccion: f.montoDetraccion,
    facturado: f.facturado,
    pagado: f.pagado,
    detraccionPagada: f.detraccionPagada,
  };
}

function otResumen(ot: OrdenTrabajo) {
  return {
    id: ot.id,
    codigo: ot.codigo,
    tipo: ot.tipo,
    estado: ot.estado,
    empresa: ot.empresa ? { id: ot.empresa.id, razonSocial: ot.empresa.razonSocial, ruc: ot.empresa.ruc } : undefined,
    curso: ot.curso ? { id: ot.curso.id, nombre: ot.curso.nombre } : null,
  };
}

/** Lo que identifica un ítem en pantalla: equipo (placa, servicio) o persona (DNI, nombre). */
function descripcionItem(equipo: OtEquipo | null, persona: OtPersona | null) {
  if (equipo) {
    return {
      tipo: TipoOt.EQUIPOS,
      id: equipo.id,
      codigo: equipo.codigo,
      placa: equipo.placa,
      tipoServicio: equipo.tipoServicio,
      certificadora: equipo.certificadora,
    };
  }
  return {
    tipo: TipoOt.PERSONAS,
    id: persona!.id,
    codigo: persona!.codigo,
    dni: persona!.dni,
    nombre: `${persona!.nombres} ${persona!.apellidos}`,
    aprobo: persona!.aprobo,
  };
}
