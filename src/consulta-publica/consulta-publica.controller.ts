import { Controller, Get, Param, ParseUUIDPipe, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator.js';
import { ReclamacionesThrottlerGuard } from '../reclamaciones/reclamaciones-throttler.guard.js';
import { ConsultaPublicaService } from './consulta-publica.service.js';
import { BuscarCertificadoPersonaDto } from './dto/buscar-certificado-persona.dto.js';
import { BuscarCertificadosEquiposDto } from './dto/buscar-certificados-equipos.dto.js';

/**
 * Consulta pública de certificados (web corporativa). Sin token; con límite por IP del
 * visitante (la reenvía web-corporativa en `X-Forwarded-For`). El captcha lo verifica
 * web-corporativa antes de llamar aquí.
 */
@Public()
@UseGuards(ReclamacionesThrottlerGuard)
@Controller('consulta-publica')
export class ConsultaPublicaController {
  constructor(private readonly service: ConsultaPublicaService) {}

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('certificados-equipos')
  certificadosEquipos(@Query() dto: BuscarCertificadosEquiposDto) {
    return this.service.certificadosEquipos(dto);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('certificados-equipos/:archivoId/archivo')
  async certificadoEquipo(
    @Param('archivoId', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) archivoId: string,
  ) {
    const { stream, nombre, mimeType, tamano } = await this.service.certificadoEquipo(archivoId);
    return new StreamableFile(stream, {
      type: mimeType,
      length: tamano,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    });
  }

  /** Devuelve el certificado encontrado o `{ data: null }` (mismo formato que usaba la web). */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('certificados-personas')
  async certificadoPersonaPorDni(@Query() dto: BuscarCertificadoPersonaDto) {
    return { data: await this.service.certificadoPersonaPorDni(dto) };
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('certificados-personas/:archivoId/archivo')
  async certificadoPersona(
    @Param('archivoId', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) archivoId: string,
  ) {
    const { stream, nombre, mimeType, tamano } = await this.service.certificadoPersona(archivoId);
    return new StreamableFile(stream, {
      type: mimeType,
      length: tamano,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    });
  }
}
