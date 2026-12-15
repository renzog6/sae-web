import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";

const clientSchema = z.object({
  name: z.string().min(1),
  tokenSha256: z.string().regex(/^[0-9a-fA-F]{64}$/, "debe ser un SHA-256 en hexadecimal (64 caracteres)"),
  saeEmail: z.string().min(1),
  saePassword: z.string().min(1),
  downloadMode: z.enum(["link", "path"]).optional(),
  downloadPathPrefix: z.string().optional(),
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
