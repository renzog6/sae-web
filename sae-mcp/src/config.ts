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
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      return list.length > 0 ? list : undefined;
    })
    .refine((list) => !list?.some((h) => /[/:]/.test(h) && !/^\[.*\]$/.test(h)), {
      message: "van sólo nombres de host, sin esquema ni puerto (ej. sae-mcp,localhost)",
    }),
  MCP_PORT: z.coerce.number().int().min(1).max(65535).default(8765),
  MCP_CLIENTS_FILE: z.string().min(1).default("./clients.json"),
  SAE_MAX_RESPONSE_CHARS: z.coerce.number().int().min(1000).default(20000),
  SAE_API_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  SAE_DOWNLOAD_DIR: z.string().min(1).default("./tmp/downloads"),
  SAE_DOWNLOAD_MODE: z.enum(["link", "path"]).default("link"),
  SAE_PUBLIC_URL: z.string().optional(),
  SAE_DOWNLOAD_TTL_MIN: z.coerce.number().int().min(1).max(1440).default(15),
  SAE_DOWNLOAD_MAX_MB: z.coerce.number().int().min(1).max(500).default(20),
  SAE_DOWNLOAD_FILE_MODE: z.enum(["600", "640", "644"]).default("600"),
  SAE_DOWNLOAD_DIR_MODE: z.enum(["700", "750", "755"]).default("700"),
  MCP_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(60),
});

/** Config ya resuelta: SAE_PUBLIC_URL siempre está (sin barra final). */
export type Config = Omit<z.infer<typeof schema>, "SAE_PUBLIC_URL"> & { SAE_PUBLIC_URL: string };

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
  let publicUrl = "";
  if (parsed.success) {
    const raw = parsed.data.SAE_PUBLIC_URL?.trim() || `http://localhost:${parsed.data.MCP_PORT}`;
    try {
      const u = new URL(raw);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocolo");
      if (u.pathname.replace(/\/+$/, "") !== "" || u.search || u.hash) throw new Error("ruta");
      publicUrl = u.origin;
      // Los enlaces se sirven por esta misma app: su host tiene que pasar la validación de Host.
      const host = u.hostname.toLowerCase();
      const { MCP_ALLOWED_HOSTS: allowed, MCP_HOST: bind } = parsed.data;
      if (allowed) {
        if (!allowed.some((h) => h.toLowerCase() === host)) {
          throw new Error(`El host "${host}" de SAE_PUBLIC_URL no está en MCP_ALLOWED_HOSTS (${allowed.join(", ")}): los enlaces /files darían 403`);
        }
      } else if (LOOPBACK_HOSTS.includes(bind) && !["localhost", "127.0.0.1", "[::1]"].includes(host)) {
        throw new Error(`El host "${host}" de SAE_PUBLIC_URL no pasa la validación de Host (MCP_HOST es loopback y no hay MCP_ALLOWED_HOSTS): agregalo a MCP_ALLOWED_HOSTS`);
      }
    } catch (error) {
      const msg = (error as Error).message;
      problems.push(
        msg.startsWith("El host")
          ? `SAE_PUBLIC_URL: ${msg}`
          : `SAE_PUBLIC_URL: debe ser una URL http(s) sin ruta (ej. http://localhost:8765), no "${raw}"`,
      );
    }
  }
  if (problems.length > 0 || !parsed.success) {
    throw new Error(`Configuración inválida de sae-mcp:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  }
  return { ...parsed.data, SAE_API_URL: parsed.data.SAE_API_URL.replace(/\/+$/, ""), SAE_PUBLIC_URL: publicUrl };
}
