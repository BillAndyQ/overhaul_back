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
import { OtPersona } from '../entities/ot-persona.entity.js';
import { OtPersonaArchivo } from '../entities/ot-persona-archivo.entity.js';
import { EstadoOt, TipoArchivoPersona, TipoOt } from '../ot.enums.js';
import { RevisionArchivosService } from './revision-archivos.service.js';
import { limpiarNombre, validarCertificadoPersona } from './validar-archivo.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Campo de permisos.config.ts que controla quién sube/elimina el certificado de una persona. */
export const CAMPO_CERTIFICADO_PERSONA = 'certificado';

export const archivoPersonaResumen = (a: OtPersonaArchivo) => ({
  id: a.id,
  tipo: a.tipo,
  nombreOriginal: a.nombreOriginal,
  mimeType: a.mimeType,
  tamano: a.tamano,
  createdAt: a.createdAt,
});

@Injectable()
export class OtPersonasArchivosService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    private readonly revision: RevisionArchivosService,
  ) {}

  /** Verifica que el rol pueda modificar el certificado y que la OT siga abierta. */
  private verificarEdicion(user: JwtPayload, estado: EstadoOt) {
    if (!puedeCampo(user.role, 'ot_persona', CAMPO_CERTIFICADO_PERSONA, 'editar')) {
      throw new ForbiddenException('Su rol no puede modificar certificados');
    }
    if (estado === EstadoOt.CERRADA) {
      throw new ConflictException('La OT está cerrada y no se puede modificar');
    }
  }

  /**
   * RF-18: sube el certificado de una persona (PDF o imagen). Si ya tenía uno, se reemplaza.
   * Se permite aunque la persona no haya aprobado (el frontend lo advierte; pregunta 10 abierta).
   */
  async subirCertificado(otId: string, personaId: string, file: Express.Multer.File, user: JwtPayload) {
    const persona = await this.dataSource.getRepository(OtPersona).findOne({
      where: { id: personaId, otId, ot: { tipo: TipoOt.PERSONAS } },
      relations: { ot: true },
    });
    if (!persona) throw new NotFoundException('El participante no existe en esta OT');
    this.verificarEdicion(user, persona.ot.estado);

    const validacion = validarCertificadoPersona(file.buffer);
    if (!validacion.ok) throw new BadRequestException(validacion.error);
    const { formato } = validacion;
    // Si trae contenido peligroso, responde 400 y no se guarda nada
    const contenido = await this.revision.revisar(file.buffer, formato);

    const tipo = TipoArchivoPersona.CERTIFICADO;
    // ot/OM-11-2026-000002/OM-11-2026-000002-1/certificado/<uuid>.pdf
    const clave = `ot/${persona.ot.codigo}/${persona.codigo}/${tipo}/${randomUUID()}.${formato.ext}`;
    await this.storage.save(clave, contenido);

    let reemplazado: OtPersonaArchivo | null = null;
    try {
      const nuevo = await this.dataSource.transaction(async (manager) => {
        reemplazado = await manager.findOneBy(OtPersonaArchivo, { personaId, tipo });
        if (reemplazado) await manager.delete(OtPersonaArchivo, { id: reemplazado.id });
        return manager.save(
          manager.create(OtPersonaArchivo, {
            personaId,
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
      if (reemplazado) await this.storage.delete((reemplazado as OtPersonaArchivo).clave);
      return archivoPersonaResumen(nuevo);
    } catch (error) {
      await this.storage.delete(clave); // no deja archivos huérfanos
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException('Otra persona subió este certificado al mismo tiempo. Recargue e intente de nuevo.');
      }
      throw error;
    }
  }

  /** Datos y contenido del archivo para verlo o descargarlo. */
  async descargar(archivoId: string) {
    const archivo = await this.dataSource.getRepository(OtPersonaArchivo).findOne({
      where: { id: archivoId },
      relations: { persona: true },
    });
    if (!archivo) throw new NotFoundException('El archivo no existe');

    const stream = await this.storage.read(archivo.clave);
    if (!stream) throw new NotFoundException('El archivo no se encuentra en el almacenamiento');

    // Nombre de descarga: el código de certificado identifica a la persona en la OT
    const ext = archivo.clave.split('.').pop();
    const nombre = `${archivo.persona.codigo}-${archivo.tipo}.${ext}`;
    return { stream, nombre, mimeType: archivo.mimeType, tamano: archivo.tamano };
  }

  async eliminar(archivoId: string, user: JwtPayload) {
    const archivo = await this.dataSource.getRepository(OtPersonaArchivo).findOne({
      where: { id: archivoId },
      relations: { persona: { ot: true } },
    });
    if (!archivo) throw new NotFoundException('El archivo no existe');
    this.verificarEdicion(user, archivo.persona.ot.estado);

    await this.dataSource.getRepository(OtPersonaArchivo).delete({ id: archivo.id });
    await this.storage.delete(archivo.clave);
  }
}
