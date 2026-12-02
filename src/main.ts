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
  // El navegador nunca debe adivinar el tipo de un archivo descargado (p. ej. tratar un PDF como HTML).
  // Los route handlers del front y de web-corporativa también la ponen; esta cubre cualquier otra vía.
  app.use((_req: unknown, res: { setHeader(nombre: string, valor: string): void }, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  // whitelist + forbidNonWhitelisted: rechaza campos que no estén en el DTO
  // transform: el controlador recibe la instancia del DTO ya transformada (trim, mayúsculas, valores por defecto)
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
