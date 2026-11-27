import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FacturaItem } from './factura-item.entity.js';
import { Factura } from './factura.entity.js';
import { FacturasController } from './facturas.controller.js';
import { FacturasService } from './facturas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Factura, FacturaItem])],
  controllers: [FacturasController],
  providers: [FacturasService],
})
export class FacturasModule {}
