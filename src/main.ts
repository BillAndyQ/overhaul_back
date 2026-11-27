import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  // prefix
  app.setGlobalPrefix('api');
  // whitelist + forbidNonWhitelisted: rechaza campos que no estén en el DTO
  // transform: el controlador recibe la instancia del DTO ya transformada (trim, mayúsculas, valores por defecto)
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
