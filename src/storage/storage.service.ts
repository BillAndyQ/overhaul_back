import type { Readable } from 'node:stream';

/**
 * Almacenamiento de archivos. El resto del sistema solo conoce esta clase:
 * hoy se implementa en disco (LocalStorageService); para pasar a S3/MinIO basta
 * con otra implementación y cambiar el proveedor en StorageModule.
 */
export abstract class StorageService {
  /** Guarda el contenido en la clave indicada (ej.: "ot/OM-11-2026-000001/.../archivo.pdf"). */
  abstract save(key: string, data: Buffer): Promise<void>;

  /** Devuelve el contenido como stream, o null si no existe. */
  abstract read(key: string): Promise<Readable | null>;

  /** Elimina el archivo. No falla si ya no existe. */
  abstract delete(key: string): Promise<void>;
}
