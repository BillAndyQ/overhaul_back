import {
  BadRequestException,
  Body,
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
import { IsEnum } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../../auth/jwt-payload.interface.js';
import { Permiso } from '../../permisos/permiso.decorator.js';
import { TipoArchivo } from '../ot.enums.js';
import { OtEquiposArchivosService } from './ot-equipos-archivos.service.js';
import { MAX_PDF } from './validar-archivo.js';

class SubirArchivoDto {
  @IsEnum(TipoArchivo, { message: 'Tipo de archivo no válido' })
  tipo: TipoArchivo;
}

/**
 * RF-11: archivos de los equipos. Ver/descargar requiere ver OT de Equipos;
 * subir y eliminar dependen además del permiso por campo (certificadoPdf, fotos, ...).
 */
@Controller('ot-equipos')
export class OtEquiposArchivosController {
  constructor(private readonly service: OtEquiposArchivosService) {}

  @Permiso('ot_equipo', 'ver')
  @Post(':id/equipos/:equipoId/archivos')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_PDF, files: 1 } }))
  subir(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('equipoId', ParseUUIDPipe) equipoId: string,
    @Body() { tipo }: SubirArchivoDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: JwtPayload,
  ) {
    if (!file) throw new BadRequestException('Adjunte un archivo');
    return this.service.subir(id, equipoId, tipo, file, user);
  }

  @Permiso('ot_equipo', 'ver')
  @Get('archivos/:archivoId')
  async descargar(@Param('archivoId', ParseUUIDPipe) archivoId: string) {
    const { stream, nombre, mimeType, tamano } = await this.service.descargar(archivoId);
    // inline: los PDF y las fotos se abren en el navegador; el nombre se usa al guardar
    return new StreamableFile(stream, {
      type: mimeType,
      length: tamano,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    });
  }

  @Permiso('ot_equipo', 'ver')
  @Delete('archivos/:archivoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  eliminar(@Param('archivoId', ParseUUIDPipe) archivoId: string, @CurrentUser() user: JwtPayload) {
    return this.service.eliminar(archivoId, user);
  }
}
