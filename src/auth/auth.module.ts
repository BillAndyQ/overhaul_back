import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { User } from './entities/user.entity.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { LimiteLoginService } from './limite-login.service.js';
import { ReclamacionesThrottlerGuard } from '../reclamaciones/reclamaciones-throttler.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { PermisosGuard } from '../permisos/permisos.guard.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('Falta la variable de entorno JWT_SECRET');
        return {
          secret,
          signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '8h') as `${number}h` },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    LimiteLoginService,
    ReclamacionesThrottlerGuard,
    // El orden importa: primero se autentica, luego se revisa el rol
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermisosGuard },
  ],
})
export class AuthModule {}
