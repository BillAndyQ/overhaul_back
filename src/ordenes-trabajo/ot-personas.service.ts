import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Not, Raw } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { Curso, Instructor, Proyecto } from '../catalogos/catalogo.entity.js';
import { validarEmpresaDeOt } from '../empresas/validar-empresa.js';
import { generarCodigoItem, generarCodigoOt } from './codigo-ot.js';
import { CreateOtPersonasDto, CreatePersonaDto } from './dto/create-ot-personas.dto.js';
import { citarColumna, validarPeriodo } from './dto/listar-ot-periodo.dto.js';
import { UpdateOtPersonasDto } from './dto/update-ot-personas.dto.js';
import { FacturaItem } from '../facturas/factura-item.entity.js';
import { OrdenTrabajo } from './entities/orden-trabajo.entity.js';
import { archivoPersonaResumen } from './archivos/ot-personas-archivos.service.js';
import { OtPersona } from './entities/ot-persona.entity.js';
import { OtPersonaArchivo } from './entities/ot-persona-archivo.entity.js';
import { normalizarNombre, resolverNombre } from './nombre-o-seleccion.js';
import { Certificadora, EstadoOt, Modalidad, TipoArchivoPersona, TipoOt } from './ot.enums.js';

const usuarioResumen = (u: User) => ({ id: u.id, username: u.username });
const catalogoResumen = (c: { id: number; nombre: string } | null) => (c ? { id: c.id, nombre: c.nombre } : null);

/** Escapa los comodines de LIKE para que se busquen como texto literal. */
const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

// Vocales con tilde o diéresis y su versión sin ella (la ñ se conserva). Mismas letras en JS y en SQL.
const CON_TILDE = 'áéíóúüàèìòù';
const SIN_TILDE = 'aeiouuaeiou';

/** Minúsculas y sin tildes: "Pérez" -> "perez". */
const sinTildes = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[áéíóúüàèìòù]/g, (c) => SIN_TILDE[CON_TILDE.indexOf(c)]);

/** Lo mismo en SQL, para comparar nombres sin tildes ni mayúsculas. */
const SQL_SIN_TILDES = (expr: string) => `translate(lower(${expr}), '${CON_TILDE}', '${SIN_TILDE}')`;

/** Campos editables de un participante, tal como llegan del DTO. */
const datosPersona = (p: CreatePersonaDto) => ({
  dni: p.dni,
  nombres: p.nombres,
  apellidos: p.apellidos,
  numeroVeces: p.numeroVeces,
  aprobo: p.aprobo,
  comentarios: p.comentarios ?? null,
});

/** Campos de la cabecera propios de OT Personas. */
const datosCabecera = (dto: CreateOtPersonasDto | UpdateOtPersonasDto) => ({
  empresaId: dto.empresaId,
  proyectoId: dto.proyectoId,
  modalidad: dto.modalidad,
  cursoId: dto.cursoId,
  fechaCurso: dto.fechaCurso,
  // Ya resueltos por validar (resolverNombre)
  instructorId: dto.instructorId ?? null,
  instructorNombre: dto.instructorNombre!,
  certificadora: dto.certificadora,
});

@Injectable()
export class OtPersonasService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Listas del formulario. Los catálogos se piden a /proyectos, /cursos e /instructores; aquí van
   * también los nombres de instructor escritos antes (sin catálogo), para sugerirlos.
   */
  async opciones() {
    const catalogo = await this.dataSource.getRepository(Instructor).find({ where: { activo: true } });
    const enCatalogo = new Set(catalogo.map((i) => normalizarNombre(i.nombre)));
    const escritos = await this.dataSource
      .getRepository(OrdenTrabajo)
      .createQueryBuilder('ot')
      .select('DISTINCT ot.instructorNombre', 'nombre')
      .where('ot.tipo = :tipo', { tipo: TipoOt.PERSONAS })
      .andWhere('ot.instructorId IS NULL')
      .andWhere('ot.instructorNombre IS NOT NULL')
      .orderBy('nombre', 'ASC')
      .limit(500)
      .getRawMany<{ nombre: string }>();
    return {
      modalidades: Object.values(Modalidad),
      certificadoras: Object.values(Certificadora),
      instructoresEscritos: escritos.map((e) => e.nombre).filter((n) => !enCatalogo.has(normalizarNombre(n))),
    };
  }

  /**
   * Verifica que la empresa exista y esté activa (salvo que sea la que la OT ya tenía), que
   * existan los ítems de catálogo y que no se repita un DNI.
   */
  private async validar(
    manager: EntityManager,
    dto: CreateOtPersonasDto | UpdateOtPersonasDto,
    empresaActualId?: number,
  ) {
    await validarEmpresaDeOt(manager, dto.empresaId, empresaActualId);
    const [proyecto, curso, instructores] = await Promise.all([
      manager.existsBy(Proyecto, { id: dto.proyectoId, activo: true }),
      manager.existsBy(Curso, { id: dto.cursoId, activo: true }),
      manager.find(Instructor, { where: { activo: true }, select: { id: true, nombre: true } }),
    ]);
    if (!proyecto) throw new BadRequestException('El proyecto seleccionado no existe');
    if (!curso) throw new BadRequestException('El curso seleccionado no existe');
    // Instructor del catálogo elegido, o nombre escrito (se vincula si coincide con uno del catálogo)
    const instructor = resolverNombre(instructores, { id: dto.instructorId, nombre: dto.instructorNombre }, 'instructor');
    dto.instructorId = instructor.id;
    dto.instructorNombre = instructor.nombre;

    const vistos = new Set<string>();
    const repetidos = new Set<string>();
    for (const { dni } of dto.personas) {
      if (vistos.has(dni)) repetidos.add(dni);
      vistos.add(dni);
    }
    if (repetidos.size) {
      const lista = [...repetidos].join(', ');
      throw new BadRequestException(
        repetidos.size === 1 ? `El DNI ${lista} está repetido en la OT` : `Los DNI ${lista} están repetidos en la OT`,
      );
    }
  }

  /** RF-15: registra la OT con sus participantes y genera los códigos (RF-16). */
  async create(dto: CreateOtPersonasDto, creadoPorId: string) {
    const id = await this.dataSource.transaction(async (manager) => {
      await this.validar(manager, dto);

      // Misma serie que OT Equipos: nextval es atómico y nunca se reinicia
      const [{ numero }] = await manager.query<{ numero: number }[]>(
        `SELECT nextval('ot_numero_seq')::int AS numero`,
      );
      const codigo = generarCodigoOt(numero, new Date());

      const ot = manager.create(OrdenTrabajo, {
        ...datosCabecera(dto),
        numero,
        codigo,
        tipo: TipoOt.PERSONAS,
        creadoPorId,
        ultimoItem: dto.personas.length,
        personas: dto.personas.map((persona, i) =>
          manager.create(OtPersona, {
            ...datosPersona(persona),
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
   * Edita la cabecera y los participantes de una OT abierta (mismas reglas que OT Equipos):
   * con `id` se actualiza, sin `id` se agrega con código nuevo, los que faltan se eliminan.
   * Los códigos nunca se reutilizan.
   */
  async update(id: string, dto: UpdateOtPersonasDto) {
    await this.dataSource.transaction(async (manager) => {
      // Bloquea la fila: dos ediciones simultáneas se procesan una tras otra
      const ot = await manager.findOne(OrdenTrabajo, {
        where: { id, tipo: TipoOt.PERSONAS },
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

      await this.validar(manager, dto, ot.empresaId);

      const existentes = await manager.findBy(OtPersona, { otId: id });
      const idsExistentes = new Set(existentes.map((p) => p.id));
      const idsRecibidos = dto.personas.flatMap((p) => (p.id ? [p.id] : []));
      if (new Set(idsRecibidos).size !== idsRecibidos.length) {
        throw new BadRequestException('Hay participantes repetidos en la lista');
      }
      if (idsRecibidos.some((personaId) => !idsExistentes.has(personaId))) {
        throw new BadRequestException('Uno o más participantes no pertenecen a esta OT');
      }

      // Un participante con certificado (RF-18) no se puede quitar
      const eliminar = existentes.filter((p) => !idsRecibidos.includes(p.id));
      if (eliminar.length) {
        const conArchivos = await manager.find(OtPersonaArchivo, {
          where: { personaId: In(eliminar.map((p) => p.id)) },
          select: { personaId: true },
        });
        if (conArchivos.length) {
          const porId = new Map(existentes.map((p) => [p.id, p.codigo]));
          const codigos = [...new Set(conArchivos.map((a) => porId.get(a.personaId)))];
          throw new ConflictException(
            `No se puede quitar ${codigos.join(', ')} porque tiene certificado. Elimine primero el certificado.`,
          );
        }
        // RF-24: tampoco a quien ya está en una factura
        const facturados = await manager.find(FacturaItem, {
          where: { otPersonaId: In(eliminar.map((p) => p.id)) },
          relations: { factura: true },
        });
        if (facturados.length) {
          const porId = new Map(existentes.map((p) => [p.id, p.codigo]));
          const detalle = facturados.map((f) => `${porId.get(f.otPersonaId!)} (factura ${f.factura.numero})`);
          throw new ConflictException(`No se puede quitar ${detalle.join(', ')} porque está facturado.`);
        }
        await manager.delete(OtPersona, { id: In(eliminar.map((p) => p.id)) });
      }

      let ultimoItem = ot.ultimoItem;
      for (const persona of dto.personas) {
        if (persona.id) {
          await manager.update(OtPersona, { id: persona.id }, datosPersona(persona));
        } else {
          ultimoItem += 1;
          await manager.insert(OtPersona, {
            ...datosPersona(persona),
            otId: id,
            item: ultimoItem,
            codigo: generarCodigoItem(ot.codigo, ultimoItem),
          });
        }
      }

      await manager.update(OrdenTrabajo, { id }, { ...datosCabecera(dto), ultimoItem, version: ot.version + 1 });
    });

    return this.findOne(id);
  }

  /**
   * Para el formulario: a partir del DNI sugiere el N° de veces (participaciones previas en
   * el mismo curso + 1, máximo 3) y devuelve los últimos nombres y apellidos registrados.
   */
  async historial(dni: string, cursoId?: number, excluirOtId?: string) {
    const repo = this.dataSource.getRepository(OtPersona);
    const otFiltro = excluirOtId ? { id: Not(excluirOtId) } : {};

    const [ultima, participaciones] = await Promise.all([
      repo.findOne({ where: { dni, ot: otFiltro }, order: { createdAt: 'DESC' } }),
      cursoId ? repo.countBy({ dni, ot: { ...otFiltro, tipo: TipoOt.PERSONAS, cursoId } }) : Promise.resolve(0),
    ]);

    return {
      dni,
      nombres: ultima?.nombres ?? null,
      apellidos: ultima?.apellidos ?? null,
      participaciones,
      numeroVecesSugerido: Math.min(participaciones + 1, 3),
    };
  }

  /**
   * RF-21: busca certificados (un resultado por participante) por DNI, nombres y apellidos,
   * empresa, RUC, N° OT o código de certificado. Un solo texto se compara con todos los
   * criterios; en el nombre, cada palabra debe aparecer (en cualquier orden y sin tildes).
   */
  async buscarCertificados(q: string | undefined, page: number, limit: number) {
    const qb = this.dataSource
      .getRepository(OtPersona)
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.ot', 'ot')
      .innerJoinAndSelect('ot.empresa', 'empresa')
      .innerJoinAndSelect('ot.curso', 'curso')
      .leftJoinAndSelect('p.archivos', 'archivo', 'archivo.tipo = :tipoArchivo', {
        tipoArchivo: TipoArchivoPersona.CERTIFICADO,
      })
      .where('ot.tipo = :tipo', { tipo: TipoOt.PERSONAS });

    const texto = q?.trim();
    if (texto) {
      // N° OT y códigos se guardan en mayúsculas y sin espacios
      const compacto = escaparLike(texto.replace(/\s+/g, '').toUpperCase());
      const palabras = sinTildes(texto).split(/\s+/).filter(Boolean).slice(0, 6).map(escaparLike);
      const nombreCompleto = SQL_SIN_TILDES(`"p"."nombres" || ' ' || "p"."apellidos"`);

      qb.andWhere(
        new Brackets((w) => {
          // Cubre "000002", "OM-11-2026-000002" (todos sus participantes) y "OM-11-2026-000002-1"
          w.where('p.codigo ILIKE :compacto', { compacto: `%${compacto}%` })
            .orWhere(`${SQL_SIN_TILDES('"empresa"."razonSocial"')} LIKE :empresa`, {
              empresa: `%${escaparLike(sinTildes(texto))}%`,
            })
            .orWhere(
              new Brackets((n) => {
                palabras.forEach((palabra, i) => {
                  n.andWhere(`${nombreCompleto} LIKE :palabra${i}`, { [`palabra${i}`]: `%${palabra}%` });
                });
              }),
            );
          if (/^\d+$/.test(compacto)) {
            w.orWhere('p.dni LIKE :dni', { dni: `%${compacto}%` }).orWhere('empresa.ruc LIKE :ruc', {
              ruc: `${compacto}%`,
            });
          }
        }),
      );
    }

    const [personas, total] = await qb
      .orderBy('ot.numero', 'DESC')
      .addOrderBy('p.item', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: personas.map((p) => ({
        id: p.id,
        codigo: p.codigo,
        dni: p.dni,
        nombres: p.nombres,
        apellidos: p.apellidos,
        numeroVeces: p.numeroVeces,
        aprobo: p.aprobo,
        certificado: p.archivos[0] ? archivoPersonaResumen(p.archivos[0]) : null,
        ot: {
          id: p.ot.id,
          codigo: p.ot.codigo,
          estado: p.ot.estado,
          fechaCurso: p.ot.fechaCurso,
          curso: catalogoResumen(p.ot.curso),
        },
        empresa: { id: p.ot.empresa.id, razonSocial: p.ot.empresa.razonSocial, ruc: p.ot.empresa.ruc },
      })),
      total,
      page,
      limit,
    };
  }

  /** Listado paginado; con `desde`/`hasta`, solo las OT cuyo curso cae en ese periodo (RF-06). */
  async findAll(page: number, limit: number, { desde, hasta }: { desde?: string; hasta?: string } = {}) {
    validarPeriodo(desde, hasta);
    const [ots, total] = await this.dataSource.getRepository(OrdenTrabajo).findAndCount({
      where: {
        tipo: TipoOt.PERSONAS,
        ...((desde || hasta) && {
          fechaCurso: Raw(
            (columna) =>
              [desde && `${citarColumna(columna)} >= :desde`, hasta && `${citarColumna(columna)} <= :hasta`].filter(Boolean).join(' AND '),
            { desde, hasta },
          ),
        }),
      },
      relations: { empresa: true, proyecto: true, curso: true },
      order: { numero: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Cantidad de participantes y de aprobados por OT, en una sola consulta
    const conteos = ots.length
      ? await this.dataSource
          .getRepository(OtPersona)
          .createQueryBuilder('p')
          .select('p.otId', 'otId')
          .addSelect('COUNT(*)::int', 'cantidad')
          .addSelect('(COUNT(*) FILTER (WHERE p.aprobo))::int', 'aprobados')
          // RF-18: participantes que ya tienen certificado
          .addSelect(
            `(COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM ot_persona_archivos a WHERE a."personaId" = p.id AND a.tipo = 'certificado')))::int`,
            'certificados',
          )
          .where('p.otId IN (:...ids)', { ids: ots.map((ot) => ot.id) })
          .groupBy('p.otId')
          .getRawMany<{ otId: string; cantidad: number; aprobados: number; certificados: number }>()
      : [];
    const conteoPorOt = new Map(conteos.map((c) => [c.otId, c]));

    return {
      data: ots.map((ot) => ({
        id: ot.id,
        codigo: ot.codigo,
        empresa: ot.empresa,
        proyecto: catalogoResumen(ot.proyecto),
        curso: catalogoResumen(ot.curso),
        modalidad: ot.modalidad,
        fechaCurso: ot.fechaCurso,
        estado: ot.estado,
        cantidadPersonas: conteoPorOt.get(ot.id)?.cantidad ?? 0,
        cantidadAprobados: conteoPorOt.get(ot.id)?.aprobados ?? 0,
        cantidadCertificados: conteoPorOt.get(ot.id)?.certificados ?? 0,
        createdAt: ot.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  async findOne(id: string) {
    const ot = await this.dataSource.getRepository(OrdenTrabajo).findOne({
      where: { id, tipo: TipoOt.PERSONAS },
      relations: {
        empresa: true,
        proyecto: true,
        curso: true,
        creadoPor: true,
        personas: { archivos: true },
      },
      order: { personas: { item: 'ASC' } },
    });
    if (!ot) throw new NotFoundException('La orden de trabajo no existe');

    return {
      id: ot.id,
      codigo: ot.codigo,
      tipo: ot.tipo,
      estado: ot.estado,
      version: ot.version,
      empresa: ot.empresa,
      proyecto: catalogoResumen(ot.proyecto),
      modalidad: ot.modalidad,
      curso: catalogoResumen(ot.curso),
      fechaCurso: ot.fechaCurso,
      instructor: { id: ot.instructorId, nombre: ot.instructorNombre ?? '' },
      certificadora: ot.certificadora,
      creadoPor: usuarioResumen(ot.creadoPor),
      createdAt: ot.createdAt,
      updatedAt: ot.updatedAt,
      personas: ot.personas.map((p) => ({
        id: p.id,
        item: p.item,
        codigo: p.codigo,
        dni: p.dni,
        nombres: p.nombres,
        apellidos: p.apellidos,
        numeroVeces: p.numeroVeces,
        aprobo: p.aprobo,
        comentarios: p.comentarios,
        // RF-18: certificado (PDF o imagen) o null
        certificado: (() => {
          const archivo = p.archivos.find((a) => a.tipo === TipoArchivoPersona.CERTIFICADO);
          return archivo ? archivoPersonaResumen(archivo) : null;
        })(),
      })),
    };
  }
}
