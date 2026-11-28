import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { dataSourceOptions } from './database/data-source.js';
import { CatalogosModule } from './catalogos/catalogos.module.js';
import { ConsultaPublicaModule } from './consulta-publica/consulta-publica.module.js';
import { EmpresasModule } from './empresas/empresas.module.js';
import { FacturasModule } from './facturas/facturas.module.js';
import { OrdenesTrabajoModule } from './ordenes-trabajo/ordenes-trabajo.module.js';
import { ReclamacionesModule } from './reclamaciones/reclamaciones.module.js';
import { ReportesModule } from './reportes/reportes.module.js';
import { StorageModule } from './storage/storage.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'overhaul_back',
    }),
    TypeOrmModule.forRoot({
      ...dataSourceOptions,
      autoLoadEntities: true,
    }),
    AuthModule,
    StorageModule,
    EmpresasModule,
    CatalogosModule,
    OrdenesTrabajoModule,
    FacturasModule,
    ReportesModule,
    ReclamacionesModule,
    ConsultaPublicaModule,
    UsuariosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
