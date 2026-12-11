// filepath: sae-backend/src/server-files/storage/local-storage.driver.ts
import { BadRequestException, Injectable } from "@nestjs/common";
import { createReadStream } from "fs";
import { access, copyFile, mkdir, rename, rm, unlink } from "fs/promises";
import { dirname, isAbsolute, join, resolve, sep } from "path";
import type { Readable } from "stream";
import { StorageDriver } from "./storage-driver";
import { getStorageRoot } from "./storage-root";

@Injectable()
export class LocalStorageDriver implements StorageDriver {
  private get root(): string {
    return getStorageRoot();
  }

  /**
   * Convierte una clave en ruta absoluta dentro de la raíz. Rechaza claves
   * absolutas o con `..`: una clave nunca puede salir de STORAGE_ROOT.
   */
  resolveKey(key: string): string {
    const normalizedKey = key.replace(/\\/g, "/");
    if (
      !normalizedKey ||
      isAbsolute(normalizedKey) ||
      normalizedKey.split("/").some((part) => part === "..")
    ) {
      throw new BadRequestException("Clave de almacenamiento inválida");
    }

    const root = this.root;
    const fullPath = resolve(join(root, normalizedKey));
    if (!fullPath.startsWith(root + sep)) {
      throw new BadRequestException("Clave de almacenamiento inválida");
    }
    return fullPath;
  }

  async putFromLocalFile(localPath: string, key: string): Promise<void> {
    const destination = this.resolveKey(key);
    await mkdir(dirname(destination), { recursive: true });
    try {
      await rename(localPath, destination);
    } catch {
      // Otro disco o volumen: copiar y borrar el temporal.
      await copyFile(localPath, destination);
      await unlink(localPath).catch(() => undefined);
    }
  }

  createReadStream(key: string): Readable {
    return createReadStream(this.resolveKey(key));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(this.resolveKey(key));
      return true;
    } catch {
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.resolveKey(key), { force: true });
  }
}
