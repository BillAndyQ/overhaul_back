import { TipoArchivo } from '../ot.enums.js';

export const MB = 1024 * 1024;
export const MAX_PDF = 20 * MB;
export const MAX_IMAGEN = 10 * MB;
export const MAX_FOTOS_POR_EQUIPO = 30;

type Formato = { mime: string; ext: string; esImagen: boolean };

/**
 * Detecta el formato por la firma de los primeros bytes ("magic bytes"), no por la
 * extensión ni por el Content-Type que envía el navegador, que se pueden falsificar.
 */
export function detectarFormato(data: Buffer): Formato | null {
  const empieza = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);

  if (empieza(0x25, 0x50, 0x44, 0x46, 0x2d)) return { mime: 'application/pdf', ext: 'pdf', esImagen: false }; // %PDF-
  if (empieza(0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', ext: 'jpg', esImagen: true };
  if (empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', ext: 'png', esImagen: true };
  if (data.subarray(0, 4).toString('ascii') === 'RIFF' && data.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp', esImagen: true };
  }
  return null;
}

/**
 * Valida el archivo según su tipo:
 *  - Certificado e informes: solo PDF, hasta 20 MB.
 *  - Fotos: JPG/PNG/WebP hasta 10 MB, o un PDF con fotos hasta 20 MB.
 * Devuelve el formato detectado o el mensaje de error.
 */
export function validarArchivo(
  tipo: TipoArchivo,
  data: Buffer,
): { ok: true; formato: Formato } | { ok: false; error: string } {
  if (!data.length) return { ok: false, error: 'El archivo está vacío' };

  const formato = detectarFormato(data);
  if (tipo === TipoArchivo.FOTO) {
    if (!formato) return { ok: false, error: 'Las fotos deben ser JPG, PNG, WebP o un PDF' };
    if (formato.esImagen && data.length > MAX_IMAGEN) {
      return { ok: false, error: 'Cada foto puede pesar como máximo 10 MB' };
    }
  } else if (formato?.mime !== 'application/pdf') {
    return { ok: false, error: 'El archivo debe ser un PDF' };
  }

  if (formato.mime === 'application/pdf' && data.length > MAX_PDF) {
    return { ok: false, error: 'El PDF puede pesar como máximo 20 MB' };
  }
  return { ok: true, formato };
}

/**
 * RF-18: el certificado de una persona puede ser un PDF (hasta 20 MB) o una imagen
 * escaneada JPG/PNG/WebP (hasta 10 MB).
 */
export function validarCertificadoPersona(
  data: Buffer,
): { ok: true; formato: Formato } | { ok: false; error: string } {
  if (!data.length) return { ok: false, error: 'El archivo está vacío' };
  const formato = detectarFormato(data);
  if (!formato) return { ok: false, error: 'El certificado debe ser un PDF o una imagen JPG, PNG o WebP' };
  if (formato.esImagen && data.length > MAX_IMAGEN) {
    return { ok: false, error: 'La imagen puede pesar como máximo 10 MB' };
  }
  if (!formato.esImagen && data.length > MAX_PDF) {
    return { ok: false, error: 'El PDF puede pesar como máximo 20 MB' };
  }
  return { ok: true, formato };
}

/** Nombre original legible y seguro (sin rutas, sin caracteres de control, máx. 255). */
export function limpiarNombre(nombre: string): string {
  // multer entrega el nombre en latin1; se convierte a UTF-8 para conservar tildes y ñ
  const utf8 = Buffer.from(nombre, 'latin1').toString('utf8');
  const limpio = utf8
    .replace(/[/\\]/g, '_')
    // oxlint-disable-next-line no-control-regex -- intencional: quita caracteres de control del nombre
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return (limpio || 'archivo').slice(0, 255);
}
