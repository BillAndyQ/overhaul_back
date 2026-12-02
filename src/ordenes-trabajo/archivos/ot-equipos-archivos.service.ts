import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, QueryFailedError } from 'typeorm';
import type { JwtPayload } from '../../auth/jwt-payload.interface.js';
import { puedeCampo } from '../../permisos/permisos.js';
import { StorageService } from '../../storage/storage.service.js';
import { OtEquipo } from '../entities/ot-equipo.entity.js';
import { OtEquipoArchivo } from '../entities/ot-equipo-archivo.entity.js';
import { EstadoOt, TipoArchivo, TipoOt } from '../ot.enums.js';
import { RevisionArchivosService } from './revision-archivos.service.js';
import { limpiarNombre, MAX_FOTOS_POR_EQUIPO, validarArchivo } from './validar-archivo.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Campo de permisos.config.ts que controla quién sube/elimina cada tipo de archivo. */
export const CAMPO_POR_TIPO: Record<TipoArchivo, string> = {
  [TipoArchivo.CERTIFICADO]: 'certificadoPdf',
  [TipoArchivo.INFORME_FINAL]: 'informeFinalPdf',
  [TipoArchivo.INFORME_CAMPO]: 'informeCampoPdf',
  [TipoArchivo.FOTO]: 'fotos',
};

export const archivoResumen = (a: OtEquipoArchivo) => ({
  id: a.id,
  tipo: a.tipo,
  nombreOriginal: a.nombreOriginal,
  mimeType: a.mimeType,
  tamano: a.tamano,
  createdAt: a.createdAt,
});

@Injectable()
export class OtEquiposArchivosService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    private readonly revision: RevisionArchivosService,
  ) {}

  /** Verifica que el rol pueda subir/eliminar ese tipo de archivo y que la OT siga abierta. */
  private verificarEdicion(user: JwtPayload, tipo: TipoArchivo, estado: EstadoOt) {
    if (!puedeCampo(user.role, 'ot_equipo', CAMPO_POR_TIPO[tipo], 'editar')) {
      throw new ForbiddenException('Su rol no puede modificar este tipo de archivo');
    }
    if (estado === EstadoOt.CERRADA) {
      throw new ConflictException('La OT está cerrada y no se puede modificar');
    }
  }

  /**
   * RF-11: sube un archivo a un equipo. Certificado e informes son únicos:
   * si ya existía uno, se reemplaza. Las fotos se acumulan (máx. 30).
   */
  async subir(otId: string, equipoId: string, tipo: TipoArchivo, file: Express.Multer.File, user: JwtPayload) {
    const equipo = await this.dataSource.getRepository(OtEquipo).findOne({
      where: { id: equipoId, otId, ot: { tipo: TipoOt.EQUIPOS } },
      relations: { ot: true },
    });
    if (!equipo) throw new NotFoundException('El equipo no existe en esta OT');
    this.verificarEdicion(user, tipo, equipo.ot.estado);

    const validacion = validarArchivo(tipo, file.buffer);
    if (!validacion.ok) throw new BadRequestException(validacion.error);
    const { formato } = validacion;

    const archivos = this.dataSource.getRepository(OtEquipoArchivo);
    if (tipo === TipoArchivo.FOTO) {
      const fotos = await archivos.countBy({ equipoId, tipo: TipoArchivo.FOTO });
      if (fotos >= MAX_FOTOS_POR_EQUIPO) {
        throw new BadRequestException(`Un equipo puede tener como máximo ${MAX_FOTOS_POR_EQUIPO} fotos`);
      }
    }

    // Se revisa al final (usa CPU): si trae contenido peligroso, responde 400 y no se guarda nada
    const contenido = await this.revision.revisar(file.buffer, formato);

    // ot/OM-11-2026-000001/OM-11-2026-000001-1/certificado/<uuid>.pdf
    const clave = `ot/${equipo.ot.codigo}/${equipo.codigo}/${tipo}/${randomUUID()}.${formato.ext}`;
    await this.storage.save(clave, contenido);

    let reemplazado: OtEquipoArchivo | null = null;
    try {
      const nuevo = await this.dataSource.transaction(async (manager) => {
        if (tipo !== TipoArchivo.FOTO) {
          reemplazado = await manager.findOneBy(OtEquipoArchivo, { equipoId, tipo });
          if (reemplazado) await manager.delete(OtEquipoArchivo, { id: reemplazado.id });
        }
        return manager.save(
          manager.create(OtEquipoArchivo, {
            equipoId,
            tipo,
            clave,
            nombreOriginal: limpiarNombre(file.originalname),
            mimeType: formato.mime,
            tamano: contenido.length,
            subidoPorId: user.sub,
          }),
        );
      });

      // El archivo anterior se borra solo cuando el nuevo ya quedó registrado
      if (reemplazado) await this.storage.delete((reemplazado as OtEquipoArchivo).clave);
      return archivoResumen(nuevo);
    } catch (error) {
      await this.storage.delete(clave); // no deja archivos huérfanos
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException('Otra persona subió este archivo al mismo tiempo. Recargue e intente de nuevo.');
      }
      throw error;
    }
  }

  /** Datos y contenido de un archivo para descargarlo o verlo. */
  async descargar(archivoId: string) {
    const archivo = await this.dataSource.getRepository(OtEquipoArchivo).findOne({
      where: { id: archivoId },
      relations: { equipo: true },
    });
    if (!archivo) throw new NotFoundException('El archivo no existe');

    const stream = await this.storage.read(archivo.clave);
    if (!stream) throw new NotFoundException('El archivo no se encuentra en el almacenamiento');

    // Nombre de descarga: el código del equipo identifica certificados e informes
    const ext = archivo.clave.split('.').pop();
    const nombre =
      archivo.tipo === TipoArchivo.FOTO
        ? archivo.nombreOriginal
        : `${archivo.equipo.codigo}-${archivo.tipo.replace('_', '-')}.${ext}`;

    return { stream, nombre, mimeType: archivo.mimeType, tamano: archivo.tamano };
  }

  async eliminar(archivoId: string, user: JwtPayload) {
    const archivo = await this.dataSource.getRepository(OtEquipoArchivo).findOne({
      where: { id: archivoId },
      relations: { equipo: { ot: true } },
    });
    if (!archivo) throw new NotFoundException('El archivo no existe');
    this.verificarEdicion(user, archivo.tipo, archivo.equipo.ot.estado);

    await this.dataSource.getRepository(OtEquipoArchivo).delete({ id: archivo.id });
    await this.storage.delete(archivo.clave);
  }
}
