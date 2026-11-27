import { Injectable, Logger } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { StorageService } from './storage.service.js';

/**
 * Guarda los archivos en una carpeta del servidor (UPLOADS_DIR, por defecto ./uploads).
 * La carpeta no se publica: los archivos solo se entregan a través de la API.
 */
@Injectable()
export class LocalStorageService extends StorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly root = resolve(process.env.UPLOADS_DIR ?? 'uploads');

  /** Convierte la clave en ruta absoluta, impidiendo salir de la carpeta raíz (../). */
  private ruta(key: string): string {
    const destino = resolve(join(this.root, key));
    const rel = relative(this.root, destino);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
      throw new Error(`Clave de archivo no válida: ${key}`);
    }
    return destino;
  }

  async save(key: string, data: Buffer): Promise<void> {
    const destino = this.ruta(key);
    await mkdir(dirname(destino), { recursive: true });
    // flag "wx": nunca sobrescribe un archivo existente (las claves llevan un UUID)
    await writeFile(destino, data, { flag: 'wx' });
  }

  async read(key: string): Promise<Readable | null> {
    const origen = this.ruta(key);
    try {
      await stat(origen);
    } catch {
      return null;
    }
    return createReadStream(origen);
  }

  async delete(key: string): Promise<void> {
    try {
      await rm(this.ruta(key), { force: true });
    } catch (error) {
      // No interrumpe la operación del usuario: queda registrado para revisarlo
      this.logger.warn(`No se pudo eliminar ${key}: ${String(error)}`);
    }
  }
}
