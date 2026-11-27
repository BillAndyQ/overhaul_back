import { TipoArchivo } from '../ot.enums.js';
import { detectarFormato, limpiarNombre, MB, validarArchivo } from './validar-archivo.js';

const pdf = (size = 100) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(size)]);
const jpg = (size = 100) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(10)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(10)]);
const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]);

describe('validar archivos (RF-11)', () => {
  it('detecta el formato por la firma', () => {
    expect(detectarFormato(pdf())?.mime).toBe('application/pdf');
    expect(detectarFormato(jpg())?.mime).toBe('image/jpeg');
    expect(detectarFormato(png)?.mime).toBe('image/png');
    expect(detectarFormato(webp)?.mime).toBe('image/webp');
    expect(detectarFormato(exe)).toBeNull();
  });

  it('el certificado y los informes solo aceptan PDF', () => {
    expect(validarArchivo(TipoArchivo.CERTIFICADO, pdf()).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.INFORME_FINAL, jpg())).toEqual({ ok: false, error: 'El archivo debe ser un PDF' });
    expect(validarArchivo(TipoArchivo.INFORME_CAMPO, exe).ok).toBe(false);
  });

  it('las fotos aceptan imágenes o PDF', () => {
    expect(validarArchivo(TipoArchivo.FOTO, jpg()).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.FOTO, png).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.FOTO, webp).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.FOTO, pdf()).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.FOTO, exe).ok).toBe(false);
  });

  it('respeta los tamaños máximos', () => {
    expect(validarArchivo(TipoArchivo.FOTO, jpg(11 * MB)).ok).toBe(false);
    expect(validarArchivo(TipoArchivo.FOTO, pdf(15 * MB)).ok).toBe(true);
    expect(validarArchivo(TipoArchivo.CERTIFICADO, pdf(21 * MB)).ok).toBe(false);
  });

  it('rechaza archivos vacíos', () => {
    expect(validarArchivo(TipoArchivo.CERTIFICADO, Buffer.alloc(0)).ok).toBe(false);
  });

  it('limpia el nombre original', () => {
    expect(limpiarNombre(Buffer.from('informe ñandú.pdf').toString('latin1'))).toBe('informe ñandú.pdf');
    expect(limpiarNombre('../../etc/passwd')).toBe('.._.._etc_passwd');
    expect(limpiarNombre('   ')).toBe('archivo');
  });
});
