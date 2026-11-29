import { HttpException, HttpStatus } from '@nestjs/common';
import { BLOQUEO_MS, FALLOS_POR_IP, FALLOS_POR_USUARIO, LimiteLoginService, VENTANA_MS } from './limite-login.service.js';

describe('LimiteLoginService (RF-SEG-01 a 03)', () => {
  let servicio: LimiteLoginService;
  let ahora: number;

  beforeEach(() => {
    servicio = new LimiteLoginService();
    ahora = Date.UTC(2026, 10, 28, 15, 0);
    servicio.ahora = () => ahora;
  });

  const bloqueado = (usuario: string, ip: string) => {
    try {
      servicio.verificar(usuario, ip);
      return null;
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      return (error as HttpException).message;
    }
  };

  it('bloquea al usuario tras 5 fallos seguidos, 15 minutos', () => {
    for (let i = 0; i < FALLOS_POR_USUARIO - 1; i++) servicio.registrarFallo('admin', '1.1.1.1');
    expect(bloqueado('admin', '1.1.1.1')).toBeNull();

    servicio.registrarFallo('admin', '1.1.1.1');
    expect(bloqueado('admin', '1.1.1.1')).toBe('Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.');
    // Desde otra IP también, y sin distinguir mayúsculas
    expect(bloqueado(' ADMIN ', '2.2.2.2')).not.toBeNull();
    // Otro usuario no se ve afectado
    expect(bloqueado('bill', '2.2.2.2')).toBeNull();

    ahora += BLOQUEO_MS - 60_000;
    expect(bloqueado('admin', '2.2.2.2')).toBe('Demasiados intentos fallidos. Espera 1 minuto e inténtalo de nuevo.');
    ahora += 60_000;
    expect(bloqueado('admin', '2.2.2.2')).toBeNull();
  });

  it('un inicio correcto reinicia el contador del usuario', () => {
    for (let i = 0; i < FALLOS_POR_USUARIO - 1; i++) servicio.registrarFallo('admin', '1.1.1.1');
    servicio.registrarExito('admin');
    servicio.registrarFallo('admin', '1.1.1.1');
    expect(bloqueado('admin', '1.1.1.1')).toBeNull();
  });

  it('los fallos se olvidan tras 15 minutos sin intentos', () => {
    for (let i = 0; i < FALLOS_POR_USUARIO - 1; i++) servicio.registrarFallo('admin', '1.1.1.1');
    ahora += VENTANA_MS + 1;
    servicio.registrarFallo('admin', '1.1.1.1');
    expect(bloqueado('admin', '1.1.1.1')).toBeNull();
  });

  it('bloquea la IP tras 20 fallos con usuarios distintos, aunque ninguno llegue a 5', () => {
    for (let i = 0; i < FALLOS_POR_IP; i++) servicio.registrarFallo(`usuario${i}`, '9.9.9.9');
    expect(bloqueado('cualquiera', '9.9.9.9')).not.toBeNull();
    expect(bloqueado('cualquiera', '8.8.8.8')).toBeNull();
  });

  it('el éxito no reinicia el contador de la IP', () => {
    for (let i = 0; i < FALLOS_POR_IP - 1; i++) servicio.registrarFallo(`usuario${i}`, '9.9.9.9');
    servicio.registrarExito('usuario0');
    servicio.registrarFallo('otro', '9.9.9.9');
    expect(bloqueado('bill', '9.9.9.9')).not.toBeNull();
  });
});
