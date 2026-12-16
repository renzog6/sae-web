import { randomBytes } from "node:crypto";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { isInside, safeFileName, safeSegment } from "./names.js";

export interface SavedFile {
  /** Ruta absoluta en disco. */
  absPath: string;
  /** Ruta relativa a SAE_DOWNLOAD_DIR, con "/" siempre. */
  relPath: string;
  /** Nombre seguro del archivo. */
  name: string;
  size: number;
}

/** No se pudo escribir el archivo (sin espacio, sin permisos...). */
export class DownloadStoreError extends Error {
  constructor(cause: unknown) {
    super("No se pudo guardar el archivo en el servidor MCP");
    this.name = "DownloadStoreError";
    this.cause = cause;
  }
}

export interface StoreModes {
  /** Permisos de los archivos, ej. 0o600. */
  file: number;
  /** Permisos de las carpetas (cliente y descarga), ej. 0o700. */
  dir: number;
}

/** Guarda binarios con nombre legible dentro de un directorio aleatorio por descarga. */
export class DownloadStore {
  readonly dir: string;

  constructor(
    dir: string,
    private readonly modes: StoreModes = { file: 0o600, dir: 0o700 },
  ) {
    this.dir = resolve(dir);
  }

  async save(clientName: string, bytes: Buffer, desiredName: string): Promise<SavedFile> {
    const name = safeFileName(desiredName);
    const clientSeg = safeSegment(clientName);
    const relPath = `${clientSeg}/${randomBytes(16).toString("hex")}/${name}`;
    if (!isInside(this.dir, relPath)) throw new Error("Ruta de descarga inválida");
    const absPath = join(this.dir, ...relPath.split("/"));
    if (!absPath.startsWith(this.dir + sep)) throw new Error("Ruta de descarga inválida");
    const downloadDir = dirname(absPath);
    const clientDir = dirname(downloadDir);
    try {
      await mkdir(downloadDir, { recursive: true, mode: this.modes.dir });
      // El umask puede recortar el modo al crear: se fija explícitamente.
      await chmod(clientDir, this.modes.dir);
      await chmod(downloadDir, this.modes.dir);
      await writeFile(absPath, bytes, { mode: this.modes.file });
      await chmod(absPath, this.modes.file);
    } catch (error) {
      await rm(downloadDir, { recursive: true, force: true }).catch(() => undefined);
      throw new DownloadStoreError(error);
    }
    return { absPath, relPath, name, size: bytes.length };
  }
}
