// filepath: sae-backend/src/server-files/storage/storage-driver.ts
import type { Readable } from "stream";

/**
 * Almacenamiento de archivos por clave (`equipments/412/<uuid>.pdf`).
 *
 * La base sólo conoce la clave. Hoy hay un driver de disco local; un driver de
 * MinIO/S3 usaría la misma clave como object key sin migrar datos.
 */
export interface StorageDriver {
  /** Mueve un archivo local (la subida temporal de multer) a `key`. */
  putFromLocalFile(localPath: string, key: string): Promise<void>;
  createReadStream(key: string): Readable;
  exists(key: string): Promise<boolean>;
  /** Borra el objeto; no falla si no existe. */
  remove(key: string): Promise<void>;
}

export const STORAGE_DRIVER = Symbol("STORAGE_DRIVER");
