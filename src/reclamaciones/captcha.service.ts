import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

const URL_VERIFICACION =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Verifica con Cloudflare Turnstile el token que envía el formulario público. */
@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  /** Reemplazable en los tests. */
  fetchFn: typeof fetch = (...args) => fetch(...args);

  async verificar(token: string, ip?: string): Promise<void> {
    const secreto = process.env.TURNSTILE_SECRET_KEY;
    if (!secreto) {
      // Sin clave no se aceptan reclamaciones: mejor un error visible que un formulario abierto a bots
      this.logger.error(
        'Falta TURNSTILE_SECRET_KEY: no se pueden verificar los captcha',
      );
      throw new ServiceUnavailableException(
        'El registro de reclamaciones no está disponible. Inténtalo más tarde.',
      );
    }

    const cuerpo = new URLSearchParams({ secret: secreto, response: token });
    if (ip) cuerpo.set('remoteip', ip);

    let resultado: { success?: boolean; 'error-codes'?: string[] };
    try {
      const res = await this.fetchFn(URL_VERIFICACION, {
        method: 'POST',
        body: cuerpo,
        signal: AbortSignal.timeout(10_000),
      });
      resultado = (await res.json()) as typeof resultado;
    } catch (error) {
      this.logger.error(`No se pudo contactar a Turnstile: ${String(error)}`);
      throw new ServiceUnavailableException(
        'No se pudo verificar el captcha. Inténtalo nuevamente.',
      );
    }

    if (!resultado.success) {
      this.logger.warn(
        `Captcha rechazado: ${(resultado['error-codes'] ?? []).join(', ')}`,
      );
      throw new BadRequestException(
        'La verificación de seguridad falló o expiró. Vuelve a intentarlo.',
      );
    }
  }
}
