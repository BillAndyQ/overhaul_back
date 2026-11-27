import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardFacturasController } from './dashboard-facturas.controller.js';
import { DashboardFacturasService } from './dashboard-facturas.service.js';
import { FacturaItem } from './factura-item.entity.js';
import { Factura } from './factura.entity.js';
import { FacturasController } from './facturas.controller.js';
import { FacturasService } from './facturas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Factura, FacturaItem])],
  controllers: [DashboardFacturasController, FacturasController],
  providers: [DashboardFacturasService, FacturasService],
})
export class FacturasModule {}
