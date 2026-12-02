import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

/** Formato detectado por `detectarFormato` (firma de los primeros bytes). */
type FormatoArchivo = { mime: string; ext: string; esImagen: boolean };

/** Archivos que se revisan a la vez (qpdf y sharp usan CPU y memoria). */
const MAX_SIMULTANEOS = 2;
const TIEMPO_MAXIMO_QPDF_MS = 20_000;
/** Salida JSON de qpdf (sin el contenido de los streams); un PDF normal ocupa mucho menos. */
const MAX_SALIDA_QPDF = 64 * 1024 * 1024;
/** Imágenes de hasta 100 megapíxeles; frena las "bombas" que se expanden al abrirlas. */
const MAX_PIXELES = 100_000_000;
/** Calidad al volver a codificar JPG y WebP: la diferencia no se nota a simple vista. */
const CALIDAD = 90;

/**
 * Claves de diccionario que solo aparecen en un PDF con contenido activo:
 * JavaScript, archivos adjuntos, formularios XFA o contenido multimedia.
 */
const CLAVES_PROHIBIDAS = new Set([
  '/JS',
  '/JavaScript',
  '/EmbeddedFiles',
  '/EF',
  '/XFA',
  '/RichMediaContent',
  '/RichMediaSettings',
]);

/** Acciones (`/S`) que ejecutan código, abren programas o envían datos. Los enlaces (/URI, /GoTo) se permiten. */
const ACCIONES_PROHIBIDAS = new Set([
  '/JavaScript',
  '/Launch',
  '/SubmitForm',
  '/ImportData',
  '/GoToE',
  '/RichMediaExecute',
  '/Rendition',
]);

/** Tipos de objeto o de anotación que llevan archivos o multimedia dentro del PDF. */
const TIPOS_PROHIBIDOS = new Set(['/EmbeddedFile', '/FileAttachment', '/RichMedia', '/Screen', '/Movie', '/Sound']);

const MENSAJE_PDF_ACTIVO =
  'El PDF contiene JavaScript, acciones automáticas o archivos adjuntos, que no se permiten. ' +
  'Vuelva a exportarlo como PDF normal (por ejemplo, con "Guardar como PDF" o "Imprimir a PDF") e inténtelo de nuevo.';

/**
 * Busca contenido activo en los objetos de un PDF, tal como los entrega
 * `qpdf --json=2 --json-key=qpdf --json-stream-data=none`. qpdf ya resolvió los objetos
 * comprimidos (object streams) y los nombres ocultos con códigos hex (`/J#61vaScript`),
 * así que aquí se ven igual que cualquier otro. Devuelve la primera razón encontrada o null.
 */
export function buscarContenidoActivo(jsonQpdf: unknown): string | null {
  const objetos = (jsonQpdf as { qpdf?: unknown[] })?.qpdf?.[1];
  if (!objetos || typeof objetos !== 'object') return 'respuesta de qpdf sin objetos';

  // Recorrido iterativo: un PDF con anidamiento muy profundo no desborda la pila
  const pendientes: unknown[] = Object.values(objetos);
  while (pendientes.length) {
    const valor = pendientes.pop();
    if (Array.isArray(valor)) {
      pendientes.push(...valor);
      continue;
    }
    if (!valor || typeof valor !== 'object') continue;

    for (const [clave, hijo] of Object.entries(valor)) {
      if (CLAVES_PROHIBIDAS.has(clave)) return `clave ${clave}`;
      if (clave === '/S' && typeof hijo === 'string' && ACCIONES_PROHIBIDAS.has(hijo)) return `acción ${hijo}`;
      if ((clave === '/Type' || clave === '/Subtype') && typeof hijo === 'string' && TIPOS_PROHIBIDOS.has(hijo)) {
        return `tipo ${hijo}`;
      }
      if (hijo && typeof hijo === 'object') pendientes.push(hijo);
    }
  }
  return null;
}

/**
 * Revisión de los archivos subidos antes de guardarlos, para que no lleguen archivos con virus
 * a quien los descargue (los certificados se publican en la consulta pública):
 *  - PDF: qpdf lee su estructura y se rechaza si trae JavaScript, acciones que abren programas,
 *    adjuntos o multimedia. El archivo se guarda tal cual (no se altera su aspecto).
 *  - Imágenes: sharp las vuelve a codificar; se descarta todo lo que no sea la imagen
 *    (metadatos, datos escondidos al final, contenido preparado).
 * Si la revisión no se puede hacer (qpdf no instalado, error interno), la subida se rechaza.
 *
 * Nota: si más adelante los certificados llevan firma digital, esta revisión la conserva
 * (no modifica el PDF); no reemplazarla por una que reescriba el PDF (Ghostscript), que la rompería.
 */
@Injectable()
export class RevisionArchivosService {
  private readonly logger = new Logger(RevisionArchivosService.name);
  private readonly qpdf = process.env.QPDF_PATH || 'qpdf';
  private enCurso = 0;
  private readonly cola: (() => void)[] = [];

  /** Devuelve el contenido que se debe guardar: el PDF original o la imagen vuelta a codificar. */
  async revisar(data: Buffer, formato: FormatoArchivo): Promise<Buffer> {
    await this.turno();
    try {
      if (formato.esImagen) return await this.recodificarImagen(data, formato);
      await this.revisarPdf(data);
      return data;
    } finally {
      this.liberar();
    }
  }

  private async turno() {
    if (this.enCurso < MAX_SIMULTANEOS) {
      this.enCurso++;
      return;
    }
    // El que libera el turno lo pasa directamente al siguiente (enCurso no cambia)
    await new Promise<void>((resolve) => this.cola.push(resolve));
  }

  private liberar() {
    const siguiente = this.cola.shift();
    if (siguiente) siguiente();
    else this.enCurso--;
  }

  private async revisarPdf(data: Buffer) {
    // qpdf necesita un archivo (no lee de la entrada estándar); se borra al terminar
    const temporal = join(tmpdir(), `oversite-revision-${randomUUID()}.pdf`);
    await writeFile(temporal, data, { mode: 0o600 });
    let salida: string;
    try {
      salida = await this.ejecutarQpdf(temporal);
    } finally {
      await rm(temporal, { force: true });
    }

    let json: unknown;
    try {
      json = JSON.parse(salida);
    } catch {
      this.logger.error('qpdf devolvió una respuesta que no es JSON');
      throw new ServiceUnavailableException('No se pudo revisar el archivo. Inténtelo más tarde.');
    }
    const razon = buscarContenidoActivo(json);
    if (razon) {
      this.logger.warn(`PDF rechazado por contenido activo (${razon})`);
      throw new BadRequestException(MENSAJE_PDF_ACTIVO);
    }
  }

  /** Ejecuta qpdf en un proceso aparte (no bloquea el event loop), con tiempo y salida máximos. */
  private ejecutarQpdf(ruta: string): Promise<string> {
    const args = ['--json=2', '--json-key=qpdf', '--json-stream-data=none', ruta];
    return new Promise((resolve, reject) => {
      execFile(
        this.qpdf,
        args,
        { timeout: TIEMPO_MAXIMO_QPDF_MS, maxBuffer: MAX_SALIDA_QPDF, windowsHide: true },
        (error, stdout, stderr) => {
          // Código 3: qpdf reparó algo y avisó, pero leyó el archivo completo
          if (!error || error.code === 3) return resolve(stdout);

          if (error.code === 'ENOENT') {
            this.logger.error(`No se encontró qpdf ("${this.qpdf}"). Instálelo o defina QPDF_PATH.`);
            return reject(new ServiceUnavailableException('No se pudo revisar el archivo. Inténtelo más tarde.'));
          }
          if (error.killed || error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
            this.logger.warn(`PDF rechazado: qpdf excedió el tiempo o el tamaño de salida`);
            return reject(new BadRequestException('El PDF es demasiado complejo para revisarlo. Vuelva a exportarlo.'));
          }
          // Código 2: archivo dañado o protegido con contraseña
          this.logger.warn(`PDF rechazado por qpdf: ${stderr.trim().split('\n')[0] ?? error.message}`);
          reject(
            new BadRequestException('El PDF está dañado o protegido con contraseña. Vuelva a exportarlo sin contraseña.'),
          );
        },
      );
    });
  }

  private async recodificarImagen(data: Buffer, formato: FormatoArchivo): Promise<Buffer> {
    try {
      // rotate() aplica la orientación EXIF antes de descartar los metadatos (si no, la foto se vería girada)
      const imagen = sharp(data, { failOn: 'error', limitInputPixels: MAX_PIXELES }).rotate();
      if (formato.mime === 'image/png') return await imagen.png().toBuffer();
      if (formato.mime === 'image/webp') return await imagen.webp({ quality: CALIDAD }).toBuffer();
      return await imagen.jpeg({ quality: CALIDAD }).toBuffer();
    } catch (error) {
      this.logger.warn(`Imagen rechazada: ${(error as Error).message}`);
      throw new BadRequestException('La imagen está dañada o no se puede procesar. Pruebe con otra.');
    }
  }
}
