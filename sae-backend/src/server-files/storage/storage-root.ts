// filepath: sae-backend/src/server-files/storage/storage-root.ts
import { isAbsolute, join, resolve } from "path";

/**
 * Raíz única del almacenamiento de archivos subidos.
 *
 * `STORAGE_ROOT` permite moverla (otro disco, volumen de Docker) sin tocar la
 * base: los registros guardan claves relativas a esta raíz. Sin la variable se
 * usa `<cwd>/storage/uploads`, que es donde siempre se guardaron.
 */
export function getStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT?.trim();
  if (configured) {
    return isAbsolute(configured)
      ? resolve(configured)
      : resolve(process.cwd(), configured);
  }
  return join(process.cwd(), "storage", "uploads");
}

/**
 * Carpeta de multer para la subida en curso. Vive dentro de la raíz para que
 * mover el archivo a su lugar final sea un `rename` en el mismo disco.
 */
export function getTempUploadDir(): string {
  return join(getStorageRoot(), "temp");
}
