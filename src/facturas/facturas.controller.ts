import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../auth/jwt-payload.interface.js';
import { CamposProtegidos } from '../permisos/campos-protegidos.decorator.js';
import { Permiso, PermisoAlguno } from '../permisos/permiso.decorator.js';
import { CreateFacturaDto } from './dto/create-factura.dto.js';
import { ItemsOtDto } from './dto/items-ot.dto.js';
import { ListFacturasDto } from './dto/list-facturas.dto.js';
import { UpdateFacturaDto } from './dto/update-factura.dto.js';
import { FacturasService } from './facturas.service.js';

/** Facturación (RF-24 a RF-29). N° de servicio y de cotización tienen permisos de campo. */
@CamposProtegidos('factura')
@Controller('facturas')
export class FacturasController {
  constructor(private readonly service: FacturasService) {}

  /** IGV, umbral y % de detracción, para calcular en pantalla igual que el servidor. */
  @PermisoAlguno(['factura', 'crear'], ['factura', 'editar'])
  @Get('parametros')
  parametros() {
    return this.service.parametros();
  }

  /** Equipos o personas de una OT, indicando cuáles ya están facturados. Va antes de :id. */
  @PermisoAlguno(['factura', 'crear'], ['factura', 'editar'])
  @Get('items-ot')
  itemsDeOt(@Query() { ot }: ItemsOtDto) {
    return this.service.itemsDeOt(ot);
  }

  @Permiso('factura', 'crear')
  @Post()
  create(@Body() dto: CreateFacturaDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user.sub);
  }

  @Permiso('factura', 'ver')
  @Get()
  findAll(@Query() { page, limit, tipo, q }: ListFacturasDto) {
    return this.service.findAll(page, limit, tipo, q);
  }

  @Permiso('factura', 'ver')
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Permiso('factura', 'editar')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateFacturaDto, @CurrentUser() user: JwtPayload) {
    return this.service.update(id, dto, user.sub);
  }
}
