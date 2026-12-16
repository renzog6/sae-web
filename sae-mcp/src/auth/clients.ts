import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";

/** Prefijo de ruta del agente: sin espacios en los bordes, con "/" (no "\\") y sin barra final. */
export function normalizePathPrefix(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return value.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

const clientSchema = z.object({
  name: z.string().min(1),
  tokenSha256: z.string().regex(/^[0-9a-fA-F]{64}$/, "debe ser un SHA-256 en hexadecimal (64 caracteres)"),
  saeEmail: z.string().min(1),
  saePassword: z.string().min(1),
  downloadMode: z.enum(["link", "path"]).optional(),
  downloadPathPrefix: z
    .string()
    .transform((v) => normalizePathPrefix(v) ?? "")
    .refine((v) => v.startsWith("/"), { message: 'debe ser una ruta absoluta que empiece con "/" (ej. /opt/data/downloads/sae)' })
    .optional(),
});

const clientsSchema = z
  .array(clientSchema)
  .min(1, "la lista de clientes está vacía")
  .superRefine((list, ctx) => {
    const names = new Set<string>();
    const hashes = new Set<string>();
    list.forEach((c, i) => {
      if (names.has(c.name)) {
        ctx.addIssue({ code: "custom", path: [i, "name"], message: `nombre de cliente duplicado: ${c.name}` });
      }
      names.add(c.name);
      const hash = c.tokenSha256.toLowerCase();
      if (hashes.has(hash)) {
        ctx.addIssue({ code: "custom", path: [i, "tokenSha256"], message: "tokenSha256 duplicado (dos clientes con el mismo token)" });
      }
      hashes.add(hash);
      if (c.downloadMode === "path" && !c.downloadPathPrefix?.trim()) {
        ctx.addIssue({ code: "custom", path: [i, "downloadPathPrefix"], message: 'es obligatorio cuando downloadMode es "path"' });
      }
    });
  });

export type McpClient = z.infer<typeof clientSchema>;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function parseClients(json: string): McpClient[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("El archivo de clientes no es JSON válido");
  }
  const parsed = clientsSchema.safeParse(raw);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(raíz)"}: ${i.message}`).join("\n");
    throw new Error(`Archivo de clientes inválido:\n${detail}`);
  }
  return parsed.data;
}

export function loadClients(file: string): McpClient[] {
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    throw new Error(`No se pudo leer el archivo de clientes: ${file} (copiá clients.example.json a clients.json)`);
  }
  return parseClients(content);
}

/** Busca el cliente por token. Compara contra todos, en tiempo constante, sin cortar antes. */
export function findClientByToken(clients: McpClient[], token: string): McpClient | undefined {
  const hash = Buffer.from(sha256Hex(token), "hex");
  let found: McpClient | undefined;
  for (const client of clients) {
    const expected = Buffer.from(client.tokenSha256, "hex");
    if (expected.length === hash.length && timingSafeEqual(expected, hash)) {
      found = client;
    }
  }
  return found;
}

export type DownloadMode = "link" | "path";

/** Modo de descarga efectivo del cliente (el suyo, o el default del servidor). */
export function downloadModeOf(client: McpClient, defaultMode: DownloadMode): DownloadMode {
  return client.downloadMode ?? defaultMode;
}

/** Valida al arrancar: un cliente en modo path necesita downloadPathPrefix (también si hereda el default). */
export function validateClientsForConfig(clients: McpClient[], defaultMode: DownloadMode): void {
  const missing = clients.filter((c) => downloadModeOf(c, defaultMode) === "path" && !c.downloadPathPrefix?.trim()).map((c) => c.name);
  if (missing.length > 0) {
    throw new Error(
      `Clientes en modo "path" sin downloadPathPrefix: ${missing.join(", ")} (definilo en clients.json o usá downloadMode "link")`,
    );
  }
}
