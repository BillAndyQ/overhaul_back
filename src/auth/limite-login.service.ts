import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

/**
 * RF-SEG-01 a RF-SEG-05: límite de intentos fallidos de inicio de sesión.
 * - Por usuario: 5 fallos seguidos → 15 minutos bloqueado (exista o no el usuario).
 * - Por IP: 20 fallos en 15 minutos → 15 minutos bloqueada.
 * Los contadores viven en memoria (un solo proceso): se reinician si el backend se reinicia.
 */

export const FALLOS_POR_USUARIO = 5;
export const FALLOS_POR_IP = 20;
export const VENTANA_MS = 15 * 60_000;
export const BLOQUEO_MS = 15 * 60_000;
/** Tope de entradas por mapa: un ataque con miles de usuarios inventados no agota la memoria. */
const MAX_ENTRADAS = 10_000;

type Registro = { fallos: number; ultimoFallo: number; bloqueadoHasta: number };

@Injectable()
export class LimiteLoginService {
  private readonly logger = new Logger(LimiteLoginService.name);
  private readonly usuarios = new Map<string, Registro>();
  private readonly ips = new Map<string, Registro>();

  /** Reemplazable en los tests. */
  ahora: () => number = () => Date.now();

  /** El usuario sin distinguir mayúsculas ni espacios cuenta como el mismo (RF-SEG-03). */
  private clave(username: string) {
    return username.trim().toLowerCase();
  }

  /** Lanza 429 si el usuario o la IP están bloqueados. Se llama antes de comprobar la contraseña. */
  verificar(username: string, ip: string) {
    const ahora = this.ahora();
    const restante = Math.max(
      this.restante(this.usuarios.get(this.clave(username)), ahora),
      this.restante(this.ips.get(ip), ahora),
    );
    if (restante > 0) {
      const minutos = Math.ceil(restante / 60_000);
      throw new HttpException(
        `Demasiados intentos fallidos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e inténtalo de nuevo.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  registrarFallo(username: string, ip: string) {
    const ahora = this.ahora();
    const usuario = this.clave(username);
    if (this.sumarFallo(this.usuarios, usuario, ahora, FALLOS_POR_USUARIO)) {
      this.logger.warn(`Usuario "${usuario}" bloqueado 15 min tras ${FALLOS_POR_USUARIO} intentos fallidos (IP ${ip})`);
    }
    if (this.sumarFallo(this.ips, ip, ahora, FALLOS_POR_IP)) {
      this.logger.warn(`IP ${ip} bloqueada 15 min tras ${FALLOS_POR_IP} intentos fallidos (último usuario "${usuario}")`);
    }
  }

  /** Un inicio de sesión correcto reinicia el contador del usuario (no el de la IP). */
  registrarExito(username: string) {
    this.usuarios.delete(this.clave(username));
  }

  private restante(registro: Registro | undefined, ahora: number) {
    return registro ? Math.max(0, registro.bloqueadoHasta - ahora) : 0;
  }

  /** Suma un fallo; devuelve true si con este fallo queda bloqueado. */
  private sumarFallo(mapa: Map<string, Registro>, clave: string, ahora: number, limite: number) {
    let registro = mapa.get(clave);
    // Fallos viejos (más de 15 min sin otro intento) se olvidan
    if (!registro || ahora - registro.ultimoFallo > VENTANA_MS) {
      registro = { fallos: 0, ultimoFallo: ahora, bloqueadoHasta: 0 };
    }
    registro.fallos++;
    registro.ultimoFallo = ahora;

    let bloqueado = false;
    if (registro.fallos >= limite) {
      registro.bloqueadoHasta = ahora + BLOQUEO_MS;
      registro.fallos = 0;
      bloqueado = true;
    }

    // Reinsertar deja la entrada al final: el Map queda ordenado del menos al más reciente
    mapa.delete(clave);
    mapa.set(clave, registro);
    this.recortar(mapa, ahora);
    return bloqueado;
  }

  private recortar(mapa: Map<string, Registro>, ahora: number) {
    if (mapa.size <= MAX_ENTRADAS) return;
    for (const [clave, r] of mapa) {
      if (r.bloqueadoHasta <= ahora && ahora - r.ultimoFallo > VENTANA_MS) mapa.delete(clave);
    }
    // Si aún sobra, se descartan los más antiguos
    for (const clave of mapa.keys()) {
      if (mapa.size <= MAX_ENTRADAS) break;
      mapa.delete(clave);
    }
  }
}
