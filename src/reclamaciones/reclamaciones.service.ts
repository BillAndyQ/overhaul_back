import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Repository } from 'typeorm';
import { validarPeriodo } from '../ordenes-trabajo/dto/listar-ot-periodo.dto.js';
import { CaptchaService } from './captcha.service.js';
import { CreateReclamacionDto } from './dto/create-reclamacion.dto.js';
import { ListReclamacionesDto } from './dto/list-reclamaciones.dto.js';
import { ResponderReclamacionDto } from './dto/responder-reclamacion.dto.js';
import { anioLima, generarNumeroHoja } from './numero-hoja.js';
import { calcularPlazo } from './plazo.js';
import { ReclamacionCorrelativo } from './reclamacion-correlativo.entity.js';
import { Reclamacion } from './reclamacion.entity.js';
import type { Proveedor } from './reclamacion.enums.js';

@Injectable()
export class ReclamacionesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(ReclamacionCorrelativo)
    private readonly correlativos: Repository<ReclamacionCorrelativo>,
    @InjectRepository(Reclamacion)
    private readonly reclamaciones: Repository<Reclamacion>,
    private readonly captcha: CaptchaService,
  ) {}

  /**
   * RF-REC-015: número que tendría la próxima hoja. Es referencial: no se reserva, así que si
   * otra persona registra antes, la hoja recibe el siguiente. El definitivo lo devuelve `create`.
   */
  async siguienteNumero(proveedor: Proveedor = 'OVERHAUL', fecha = new Date()) {
    const anio = anioLima(fecha);
    const fila = await this.correlativos.findOneBy({ proveedor, anio });
    return {
      siguiente: generarNumeroHoja(anio, (fila?.ultimo ?? 0) + 1, proveedor),
    };
  }

  /** RF-REC-001 a RF-REC-014: registra la hoja y devuelve su número y fecha de emisión. */
  async create(dto: CreateReclamacionDto, ip?: string) {
    await this.captcha.verificar(dto.captchaToken, ip);

    return this.dataSource.transaction(async (manager) => {
      const fechaEmision = new Date();
      const anio = anioLima(fechaEmision);
      const proveedor: Proveedor = dto.proveedor ?? 'OVERHAUL';

      // Atómico y dentro de la transacción: si el registro falla, el correlativo no se consume.
      // Un correlativo por empresa y año.
      const [{ ultimo }] = await manager.query<{ ultimo: number }[]>(
        `INSERT INTO "reclamacion_correlativos" ("proveedor", "anio", "ultimo") VALUES ($1, $2, 1)
         ON CONFLICT ("proveedor", "anio") DO UPDATE SET "ultimo" = "reclamacion_correlativos"."ultimo" + 1
         RETURNING "ultimo"`,
        [proveedor, anio],
      );

      const {
        captchaToken: _token,
        proveedor: _proveedor,
        menorEdad,
        apoderadoNombre,
        apoderadoDocumento,
        autorizaEncuesta,
        numeroPedido,
        monto,
        ...datos
      } = dto;
      const reclamacion = manager.create(Reclamacion, {
        ...datos,
        proveedor,
        numeroHoja: generarNumeroHoja(anio, ultimo, proveedor),
        fechaEmision,
        menorEdad,
        // RF-REC-005: los datos del apoderado solo se guardan si es menor de edad
        apoderadoNombre: menorEdad ? (apoderadoNombre ?? null) : null,
        apoderadoDocumento: menorEdad ? (apoderadoDocumento ?? null) : null,
        autorizaEncuesta: autorizaEncuesta === true,
        // CL-06: opcionales
        numeroPedido: numeroPedido || null,
        monto: monto ?? null,
        estado: 'Pendiente',
      });
      await manager.save(reclamacion);

      return {
        numeroHoja: reclamacion.numeroHoja,
        fechaEmision: reclamacion.fechaEmision,
      };
    });
  }

  /** RF-REC-021 a RF-REC-026, RF-REC-029, RF-REC-030: listado administrativo paginado. */
  async listar(filtros: ListReclamacionesDto) {
    const {
      search,
      proveedor,
      tipo,
      estado,
      desde,
      hasta,
      orden,
      sentido,
      page,
      limit,
    } = filtros;
    validarPeriodo(desde, hasta);

    const qb = this.reclamaciones.createQueryBuilder('r');
    if (proveedor) qb.andWhere('r.proveedor = :proveedor', { proveedor });
    if (tipo) qb.andWhere('r.tipoReclamo = :tipo', { tipo });
    if (estado) qb.andWhere('r.estado = :estado', { estado });
    if (desde) qb.andWhere(`${FECHA_EMISION_LIMA} >= :desde`, { desde });
    if (hasta) qb.andWhere(`${FECHA_EMISION_LIMA} <= :hasta`, { hasta });

    const texto = search?.trim();
    if (texto) {
      const patron = `%${escaparLike(texto)}%`;
      qb.andWhere(
        new Brackets((w) => {
          // Cada orWhere lleva su parámetro (TypeORM 1.x)
          w.where('r.numeroHoja ILIKE :hoja', { hoja: patron })
            .orWhere('r.numeroDocumento ILIKE :documento', {
              documento: patron,
            })
            .orWhere(`(r.nombres || ' ' || r.apellidos) ILIKE :nombre`, {
              nombre: patron,
            })
            .orWhere(`(r.apellidos || ' ' || r.nombres) ILIKE :apellido`, {
              apellido: patron,
            });
        }),
      );
    }

    const direccion = sentido === 'asc' ? 'ASC' : 'DESC';
    const [filas, total] = await qb
      .orderBy(`r.${orden}`, direccion)
      // Desempate estable: el número de hoja crece con la fecha de emisión
      .addOrderBy('r.numeroHoja', direccion)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const ahora = new Date();
    return {
      data: filas.map((r) => ({
        id: r.id,
        proveedor: r.proveedor,
        numeroHoja: r.numeroHoja,
        fechaEmision: r.fechaEmision,
        consumidor: `${r.nombres} ${r.apellidos}`,
        tipoDocumento: r.tipoDocumento,
        numeroDocumento: r.numeroDocumento,
        tipoReclamo: r.tipoReclamo,
        monto: r.monto,
        estado: r.estado,
        fechaRespuesta: r.fechaRespuesta,
        ...calcularPlazo(r.fechaEmision, r.estado, ahora),
      })),
      total,
      page,
      limit,
    };
  }

  /** RF-REC-020, RF-REC-027, RF-REC-028: hoja completa con su respuesta, estado y plazo. */
  async findOne(id: string) {
    const r = await this.reclamaciones.findOne({
      where: { id },
      relations: { respondidoPor: true },
    });
    if (!r) throw new NotFoundException('La reclamación no existe');

    const { respondidoPor, ...datos } = r;
    return {
      ...datos,
      respondidoPor: respondidoPor
        ? { id: respondidoPor.id, username: respondidoPor.username }
        : null,
      ...calcularPlazo(r.fechaEmision, r.estado),
    };
  }

  /**
   * RF-REC-016 a RF-REC-019: registra o corrige la respuesta del proveedor. La reclamación pasa a
   * Respondido; se guarda quién y cuándo. Corregir sobrescribe el texto anterior.
   */
  async responder(id: string, dto: ResponderReclamacionDto, usuarioId: string) {
    await this.dataSource.transaction(async (manager) => {
      // Bloquea la fila: dos respuestas simultáneas se procesan una tras otra
      const actual = await manager.findOne(Reclamacion, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!actual) throw new NotFoundException('La reclamación no existe');
      if (actual.version !== dto.version) {
        throw new ConflictException(
          'Otra persona modificó esta reclamación mientras usted la editaba. Recargue la página para ver los cambios.',
        );
      }

      await manager.update(
        Reclamacion,
        { id },
        {
          observacionesProveedor: dto.observacionesProveedor,
          fechaRespuesta: new Date(),
          respondidoPorId: usuarioId,
          estado: 'Respondido',
          version: actual.version + 1,
        },
      );
    });
    return this.findOne(id);
  }
}

/** Fecha de emisión (timestamptz) como fecha en hora de Lima. */
const FECHA_EMISION_LIMA = `(r."fechaEmision" AT TIME ZONE 'America/Lima')::date`;

const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');
