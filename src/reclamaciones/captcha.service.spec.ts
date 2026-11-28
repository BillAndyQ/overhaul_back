import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CaptchaService } from './captcha.service.js';
import { ipCliente } from './cliente-ip.js';

function servicio(respuesta: unknown) {
  const s = new CaptchaService();
  const fetchFn = vi.fn(() =>
    respuesta instanceof Error
      ? Promise.reject(respuesta)
      : Promise.resolve(new Response(JSON.stringify(respuesta))),
  );
  s.fetchFn = fetchFn as unknown as typeof fetch;
  return { s, fetchFn };
}

describe('CaptchaService (Turnstile)', () => {
  const original = process.env.TURNSTILE_SECRET_KEY;
  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = 'secreto';
  });
  afterAll(() => {
    process.env.TURNSTILE_SECRET_KEY = original;
  });

  it('acepta un token válido y envía la IP del visitante', async () => {
    const { s, fetchFn } = servicio({ success: true });
    await expect(s.verificar('tok', '1.2.3.4')).resolves.toBeUndefined();
    const cuerpo = (
      fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    )[1].body as URLSearchParams;
    expect(cuerpo.get('response')).toBe('tok');
    expect(cuerpo.get('remoteip')).toBe('1.2.3.4');
  });

  it('rechaza con 400 un token inválido', async () => {
    const { s } = servicio({
      success: false,
      'error-codes': ['invalid-input-response'],
    });
    await expect(s.verificar('tok')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('con TURNSTILE_HOSTNAMES, solo acepta tokens resueltos en esos dominios', async () => {
    const anterior = process.env.TURNSTILE_HOSTNAMES;
    process.env.TURNSTILE_HOSTNAMES =
      ' overhaulmining.com, www.overhaulmining.com ';
    try {
      await expect(
        servicio({
          success: true,
          hostname: 'WWW.overhaulmining.com',
        }).s.verificar('tok'),
      ).resolves.toBeUndefined();
      await expect(
        servicio({ success: true, hostname: 'otro-sitio.com' }).s.verificar(
          'tok',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        servicio({ success: true }).s.verificar('tok'),
      ).rejects.toBeInstanceOf(BadRequestException);
    } finally {
      if (anterior === undefined) delete process.env.TURNSTILE_HOSTNAMES;
      else process.env.TURNSTILE_HOSTNAMES = anterior;
    }
  });

  it('sin TURNSTILE_HOSTNAMES no comprueba el dominio (claves de prueba)', async () => {
    const anterior = process.env.TURNSTILE_HOSTNAMES;
    delete process.env.TURNSTILE_HOSTNAMES;
    await expect(
      servicio({ success: true, hostname: 'example.com' }).s.verificar('tok'),
    ).resolves.toBeUndefined();
    if (anterior !== undefined) process.env.TURNSTILE_HOSTNAMES = anterior;
  });

  it('responde 503 si Turnstile no contesta o falta la clave', async () => {
    await expect(
      servicio(new Error('sin red')).s.verificar('tok'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    delete process.env.TURNSTILE_SECRET_KEY;
    await expect(
      servicio({ success: true }).s.verificar('tok'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('ipCliente', () => {
  it('toma la primera IP de X-Forwarded-For y si no, la de la conexión', () => {
    expect(
      ipCliente({
        headers: { 'x-forwarded-for': '200.1.1.1, 172.18.0.3' },
        ip: '172.18.0.3',
      }),
    ).toBe('200.1.1.1');
    expect(ipCliente({ headers: {}, ip: '127.0.0.1' })).toBe('127.0.0.1');
  });
});
