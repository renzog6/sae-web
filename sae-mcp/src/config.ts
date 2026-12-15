import { z } from "zod";

const LOOPBACK_HOSTS = ["127.0.0.1", "localhost", "::1"];

const schema = z.object({
  SAE_API_URL: z.url({ message: "debe ser una URL (ej. http://localhost:3305/api)" }),
  MCP_HOST: z.string().min(1).default("127.0.0.1"),
  MCP_ALLOWED_HOSTS: z
    .string()
    .optional()
    .transform((v) => {
      const list = (v ?? "")
        .split(",")
        .map((h) => h.trim())
        .filter(Boolean);
      return list.length > 0 ? list : undefined;
    }),
  MCP_PORT: z.coerce.number().int().min(1).max(65535).default(8765),
  MCP_CLIENTS_FILE: z.string().min(1).default("./clients.json"),
  SAE_MAX_RESPONSE_CHARS: z.coerce.number().int().min(1000).default(20000),
  SAE_API_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  const problems: string[] = [];
  if (!parsed.success) {
    for (const i of parsed.error.issues) problems.push(`${i.path.join(".") || "(entorno)"}: ${i.message}`);
  } else {
    const { SAE_API_URL, MCP_HOST, MCP_ALLOWED_HOSTS } = parsed.data;
    const pathname = new URL(SAE_API_URL).pathname.replace(/\/+$/, "");
    if (pathname !== "/api") {
      problems.push(`SAE_API_URL: la ruta debe ser exactamente /api (ej. http://localhost:3305/api), no "${pathname || "/"}"`);
    }
    if (!LOOPBACK_HOSTS.includes(MCP_HOST) && !MCP_ALLOWED_HOSTS) {
      problems.push(
        `MCP_ALLOWED_HOSTS: es obligatorio cuando MCP_HOST (${MCP_HOST}) no es loopback; listá los hosts permitidos separados por comas (ej. sae-mcp,localhost)`,
      );
    }
  }
  if (problems.length > 0 || !parsed.success) {
    throw new Error(`Configuración inválida de sae-mcp:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  }
  return { ...parsed.data, SAE_API_URL: parsed.data.SAE_API_URL.replace(/\/+$/, "") };
}
