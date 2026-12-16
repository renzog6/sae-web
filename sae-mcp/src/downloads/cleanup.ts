import { lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { LinkRegistry } from "./links.js";
import { safeSegment } from "./names.js";

const MAX_INTERVAL_MS = 10 * 60 * 1000;
const MIN_INTERVAL_MS = 60 * 1000;
const DOWNLOAD_DIR = /^[0-9a-f]{32}$/;

/** Cada cuánto corre: 10 min, o la mitad del TTL si es menor, con piso de 1 min. */
export function cleanupIntervalMs(ttlMs: number): number {
  return Math.max(MIN_INTERVAL_MS, Math.min(MAX_INTERVAL_MS, Math.floor(ttlMs / 2)));
}

/**
 * Borra enlaces vencidos y archivos más viejos que el TTL (también en modo path).
 * Sólo toca lo que crea el store: <cliente seguro>/<32 hex>/ como carpetas reales
 * (sin seguir enlaces simbólicos). Todo lo demás en SAE_DOWNLOAD_DIR se deja.
 */
export function createCleanup(opts: { dir: string; ttlMs: number; links: LinkRegistry; clock?: () => number }) {
  const clock = opts.clock ?? Date.now;
  let timer: NodeJS.Timeout | undefined;

  async function realDir(path: string) {
    const info = await lstat(path).catch(() => undefined);
    return info && info.isDirectory() && !info.isSymbolicLink() ? info : undefined;
  }

  async function runOnce(): Promise<number> {
    let removed = 0;
    for (const path of opts.links.purgeExpired()) {
      // Mismo recaudo: sólo si el archivo está en <32 hex>/ dentro del directorio de descargas.
      const dlDir = join(path, "..");
      if (DOWNLOAD_DIR.test(dlDir.split(/[\\/]/).pop() ?? "") && (await realDir(dlDir))) {
        await rm(dlDir, { recursive: true, force: true }).catch(() => undefined);
        removed++;
      }
    }
    const clients = await readdir(opts.dir).catch(() => [] as string[]);
    for (const clientName of clients) {
      if (clientName !== safeSegment(clientName)) continue;
      const clientDir = join(opts.dir, clientName);
      if (!(await realDir(clientDir))) continue;
      for (const dirName of await readdir(clientDir).catch(() => [] as string[])) {
        if (!DOWNLOAD_DIR.test(dirName)) continue;
        const dlDir = join(clientDir, dirName);
        const info = await realDir(dlDir);
        if (info && clock() - info.mtimeMs > opts.ttlMs) {
          await rm(dlDir, { recursive: true, force: true }).catch(() => undefined);
          removed++;
        }
      }
    }
    return removed;
  }

  function start(): void {
    if (timer) return;
    timer = setInterval(() => void runOnce().catch(() => undefined), cleanupIntervalMs(opts.ttlMs));
    timer.unref();
  }

  function stop(): void {
    if (timer) clearInterval(timer);
    timer = undefined;
  }

  return { runOnce, start, stop };
}

export type Cleanup = ReturnType<typeof createCleanup>;
