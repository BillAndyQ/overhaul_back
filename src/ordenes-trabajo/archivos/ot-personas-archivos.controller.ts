import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../../auth/jwt-payload.interface.js';
import { Permiso } from '../../permisos/permiso.decorator.js';
import { OtPersonasArchivosService } from './ot-personas-archivos.service.js';
import { MAX_PDF } from './validar-archivo.js';

/**
 * RF-18: certificado de cada persona. Ver/descargar requiere ver OT de Personas;
 * subir y eliminar dependen además del permiso por campo `certificado`.
 */
@Controller('ot-personas')
export class OtPersonasArchivosController {
  constructor(private readonly service: OtPersonasArchivosService) {}

  @Permiso('ot_persona', 'ver')
  @Post(':id/personas/:personaId/certificado')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_PDF, files: 1 } }))
  subirCertificado(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!file) throw new BadRequestException('Adjunte un archivo');
    return this.service.subirCertificado(id, personaId, file, user);
  }

  @Permiso('ot_persona', 'ver')
  @Get('archivos/:archivoId')
  async descargar(@Param('archivoId', ParseUUIDPipe) archivoId: string) {
    const { stream, nombre, mimeType, tamano } = await this.service.descargar(archivoId);
    return new StreamableFile(stream, {
      type: mimeType,
      length: tamano,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    });
  }

  @Permiso('ot_persona', 'ver')
  @Delete('archivos/:archivoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  eliminar(@Param('archivoId', ParseUUIDPipe) archivoId: string, @CurrentUser() user: JwtPayload) {
    return this.service.eliminar(archivoId, user);
  }
}
