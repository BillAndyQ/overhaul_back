import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OtEquipoArchivo } from '../ordenes-trabajo/entities/ot-equipo-archivo.entity.js';
import { OtEquipo } from '../ordenes-trabajo/entities/ot-equipo.entity.js';
import { OtPersonaArchivo } from '../ordenes-trabajo/entities/ot-persona-archivo.entity.js';
import { OtPersona } from '../ordenes-trabajo/entities/ot-persona.entity.js';
import { TipoArchivo, TipoArchivoPersona, TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { StorageService } from '../storage/storage.service.js';
import type { BuscarCertificadoPersonaDto } from './dto/buscar-certificado-persona.dto.js';
import type { BuscarCertificadosEquiposDto } from './dto/buscar-certificados-equipos.dto.js';

/** Máximo de filas por consulta pública (una empresa grande no debería llegar). */
const MAX_RESULTADOS = 500;

/** Placa sin guiones ni espacios y en mayúsculas: "abc 123", "ABC123" y "abc-123" son la misma. */
export function normalizarPlaca(placa: string) {
  return placa.replace(/[\s-]+/g, '').toUpperCase();
}

export type CertificadoEquipoPublico = {
  codigo: string;
  placa: string;
  tipoUnidad: string;
  tipoServicio: string;
  certificadora: string;
  inspector: string;
  fechaServicio: string;
  empresa: string;
  ruc: string;
  /** Id del archivo del certificado, para descargarlo. */
  certificadoId: string;
};

export type CertificadoPersonaPublico = {
  codigo: string;
  dni: string;
  nombres: string;
  apellidos: string;
  curso: string;
  fechaCurso: string;
  certificadora: string;
  /** Id del archivo del certificado, para descargarlo. */
  certificadoId: string;
};

/**
 * Consultas públicas de la web corporativa. El backend no está expuesto a internet: llegan
 * por el servidor de web-corporativa, que antes verifica el captcha (Cloudflare Turnstile).
 * Solo entrega datos de equipos o personas con certificado cargado, y de los archivos, solo el certificado.
 */
@Injectable()
export class ConsultaPublicaService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
  ) {}

  async certificadosEquipos({ ruc, placa }: BuscarCertificadosEquiposDto): Promise<CertificadoEquipoPublico[]> {
    const placaNormalizada = placa ? normalizarPlaca(placa) : '';
    if (!ruc && !placaNormalizada) {
      throw new BadRequestException('Ingrese al menos un RUC o una placa');
    }

    const qb = this.dataSource
      .getRepository(OtEquipo)
      .createQueryBuilder('e')
      .innerJoin('e.ot', 'ot')
      .innerJoin('ot.empresa', 'empresa')
      .innerJoin(OtEquipoArchivo, 'a', 'a.equipoId = e.id AND a.tipo = :tipoArchivo', {
        tipoArchivo: TipoArchivo.CERTIFICADO,
      })
      .select('e.codigo', 'codigo')
      .addSelect('e.placa', 'placa')
      .addSelect('e.tipoUnidad', 'tipoUnidad')
      .addSelect('e.tipoServicio', 'tipoServicio')
      .addSelect('e.certificadora', 'certificadora')
      .addSelect('e.inspectorNombre', 'inspector')
      .addSelect(`TO_CHAR(e.fechaServicio, 'YYYY-MM-DD')`, 'fechaServicio')
      .addSelect('empresa.razonSocial', 'empresa')
      .addSelect('empresa.ruc', 'ruc')
      .addSelect('a.id', 'certificadoId')
      .where('ot.tipo = :tipo', { tipo: TipoOt.EQUIPOS });

    // Coincidencia exacta (no parcial): la consulta pública no sirve para recorrer placas o empresas
    if (ruc) qb.andWhere('empresa.ruc = :ruc', { ruc });
    if (placaNormalizada) {
      qb.andWhere(`UPPER(REPLACE(REPLACE("e"."placa", '-', ''), ' ', '')) = :placa`, { placa: placaNormalizada });
    }

    return qb
      .orderBy('e.fechaServicio', 'DESC')
      .addOrderBy('e.codigo', 'DESC')
      .limit(MAX_RESULTADOS)
      .getRawMany<CertificadoEquipoPublico>();
  }

  /** Certificado de un equipo para descargar. Cualquier otro archivo (informes, fotos) da 404. */
  async certificadoEquipo(archivoId: string) {
    const archivo = await this.dataSource.getRepository(OtEquipoArchivo).findOne({
      where: { id: archivoId, tipo: TipoArchivo.CERTIFICADO },
      relations: { equipo: true },
    });
    if (!archivo) throw new NotFoundException('El certificado no existe');

    const stream = await this.storage.read(archivo.clave);
    if (!stream) throw new NotFoundException('El certificado no existe');

    const ext = archivo.clave.split('.').pop();
    return {
      stream,
      nombre: `${archivo.equipo.codigo}-certificado.${ext}`,
      mimeType: archivo.mimeType,
      tamano: archivo.tamano,
    };
  }

  /**
   * Certificado de una persona por DNI y código, los dos exactos (como pide la web: con
   * solo el DNI no se listan los cursos de alguien). Null si no hay certificado cargado.
   */
  async certificadoPersonaPorDni({ dni, codigo }: BuscarCertificadoPersonaDto): Promise<CertificadoPersonaPublico | null> {
    const fila = await this.dataSource
      .getRepository(OtPersona)
      .createQueryBuilder('p')
      .innerJoin('p.ot', 'ot')
      .innerJoin('ot.curso', 'curso')
      .innerJoin(OtPersonaArchivo, 'a', 'a.personaId = p.id AND a.tipo = :tipoArchivo', {
        tipoArchivo: TipoArchivoPersona.CERTIFICADO,
      })
      .select('p.codigo', 'codigo')
      .addSelect('p.dni', 'dni')
      .addSelect('p.nombres', 'nombres')
      .addSelect('p.apellidos', 'apellidos')
      .addSelect('curso.nombre', 'curso')
      .addSelect(`TO_CHAR(ot.fechaCurso, 'YYYY-MM-DD')`, 'fechaCurso')
      .addSelect('ot.certificadora', 'certificadora')
      .addSelect('a.id', 'certificadoId')
      .where('ot.tipo = :tipo', { tipo: TipoOt.PERSONAS })
      .andWhere('p.dni = :dni', { dni })
      .andWhere('p.codigo = :codigo', { codigo })
      .getRawOne<CertificadoPersonaPublico>();
    return fila ?? null;
  }

  /** Certificado de una persona para descargar. */
  async certificadoPersona(archivoId: string) {
    const archivo = await this.dataSource.getRepository(OtPersonaArchivo).findOne({
      where: { id: archivoId, tipo: TipoArchivoPersona.CERTIFICADO },
      relations: { persona: true },
    });
    if (!archivo) throw new NotFoundException('El certificado no existe');

    const stream = await this.storage.read(archivo.clave);
    if (!stream) throw new NotFoundException('El certificado no existe');

    const ext = archivo.clave.split('.').pop();
    return {
      stream,
      nombre: `${archivo.persona.codigo}-certificado.${ext}`,
      mimeType: archivo.mimeType,
      tamano: archivo.tamano,
    };
  }
}
