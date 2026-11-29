import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CaptchaService } from './captcha.service.js';
import { ReclamacionCorrelativo } from './reclamacion-correlativo.entity.js';
import { Reclamacion } from './reclamacion.entity.js';
import { ReclamacionesThrottlerGuard } from './reclamaciones-throttler.guard.js';
import { ReclamacionesController } from './reclamaciones.controller.js';
import { ReclamacionesService } from './reclamaciones.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Reclamacion, ReclamacionCorrelativo]),
    // Límite por defecto; cada ruta fija el suyo con @Throttle. Contadores en memoria (un solo proceso).
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 30 }],
      // Lo usan también el login y la consulta pública: el mensaje llega al usuario
      errorMessage: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
    }),
  ],
  controllers: [ReclamacionesController],
  providers: [
    ReclamacionesService,
    CaptchaService,
    ReclamacionesThrottlerGuard,
  ],
})
export class ReclamacionesModule {}
