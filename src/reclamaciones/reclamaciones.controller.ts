import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { Permiso } from '../permisos/permiso.decorator.js';
import { ipCliente } from './cliente-ip.js';
import { CreateReclamacionDto } from './dto/create-reclamacion.dto.js';
import { ListReclamacionesDto } from './dto/list-reclamaciones.dto.js';
import { ResponderReclamacionDto } from './dto/responder-reclamacion.dto.js';
import { SiguienteNumeroDto } from './dto/siguiente-numero.dto.js';
import { ReclamacionesThrottlerGuard } from './reclamaciones-throttler.guard.js';
import { ReclamacionesService } from './reclamaciones.service.js';

/**
 * Libro de Reclamaciones.
 * - Públicas (formulario de web-corporativa): número siguiente y registro, con límite por IP.
 * - Internas (OVERSITE, con token y permiso `reclamacion`): listado, detalle y respuesta.
 */
@Controller('reclamaciones')
export class ReclamacionesController {
  constructor(private readonly reclamacionesService: ReclamacionesService) {}

  /** RF-REC-015. Ruta estática: va antes de `:id`. */
  @Public()
  @UseGuards(ReclamacionesThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('siguiente-numero')
  siguienteNumero(@Query() query: SiguienteNumeroDto) {
    return this.reclamacionesService.siguienteNumero(query.proveedor);
  }

  /** RF-REC-001 a RF-REC-014: hasta 5 hojas cada 10 minutos por visitante. */
  @Public()
  @UseGuards(ReclamacionesThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  @Post()
  create(@Body() dto: CreateReclamacionDto, @Req() req: Request) {
    return this.reclamacionesService.create(dto, ipCliente(req));
  }

  /** RF-REC-021 a RF-REC-026, RF-REC-029, RF-REC-030. */
  @Permiso('reclamacion', 'ver')
  @Get()
  listar(@Query() filtros: ListReclamacionesDto) {
    return this.reclamacionesService.listar(filtros);
  }

  /** RF-REC-020, RF-REC-027, RF-REC-028. */
  @Permiso('reclamacion', 'ver')
  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ) {
    return this.reclamacionesService.findOne(id);
  }

  /** RF-REC-016 a RF-REC-019: registrar o corregir la respuesta del proveedor. */
  @Permiso('reclamacion', 'editar')
  @Patch(':id/respuesta')
  responder(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() dto: ResponderReclamacionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reclamacionesService.responder(id, dto, user.sub);
  }
}
