import { randomBytes } from "node:crypto";

export interface LinkEntry {
  absPath: string;
  filename: string;
  contentType: string;
  expiresAt: number;
  client: string;
}

/** Enlaces de descarga de un solo uso, en memoria. El token es la credencial. */
export class LinkRegistry {
  private readonly links = new Map<string, LinkEntry>();

  constructor(private readonly clock: () => number = Date.now) {}

  create(entry: Omit<LinkEntry, "expiresAt">, ttlMs: number): { token: string; expiresAt: number } {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = this.clock() + ttlMs;
    this.links.set(token, { ...entry, expiresAt });
    return { token, expiresAt };
  }

  /** Devuelve y borra el enlace (un solo uso). Vencido o desconocido: undefined. */
  consume(token: string): LinkEntry | undefined {
    const entry = this.links.get(token);
    if (!entry) return undefined;
    this.links.delete(token);
    return entry.expiresAt > this.clock() ? entry : undefined;
  }

  /** Quita los vencidos y devuelve sus rutas para borrar los archivos. */
  purgeExpired(): string[] {
    const now = this.clock();
    const paths: string[] = [];
    for (const [token, entry] of this.links) {
      if (entry.expiresAt <= now) {
        this.links.delete(token);
        paths.push(entry.absPath);
      }
    }
    return paths;
  }

  get size(): number {
    return this.links.size;
  }
}
