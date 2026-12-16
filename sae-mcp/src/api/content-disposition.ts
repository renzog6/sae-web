function decodeExtended(value: string): string | undefined {
  // RFC 5987/8187: charset'lang'percent-encoded
  const m = /^([A-Za-z0-9!#$%&+^_`{}~-]+)'[^']*'(.*)$/.exec(value);
  if (!m) return undefined;
  const charset = m[1]!.toLowerCase();
  try {
    if (charset === "utf-8" || charset === "utf8") return decodeURIComponent(m[2]!);
    if (charset === "iso-8859-1" || charset === "latin1") {
      const bytes = Buffer.from(m[2]!.replace(/%([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1");
      return bytes.toString("latin1");
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Extrae el nombre de archivo de un Content-Disposition (prefiere filename*=UTF-8''...). */
export function parseContentDisposition(header: string | null | undefined): string | undefined {
  if (!header) return undefined;
  let plain: string | undefined;
  let extended: string | undefined;
  // Partes separadas por ";" respetando comillas.
  const parts: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < header.length; i++) {
    const ch = header[i]!;
    if (ch === "\\" && quoted && i + 1 < header.length) {
      cur += ch + header[++i];
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (ch === ";" && !quoted) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  for (const part of parts.slice(1)) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim().toLowerCase();
    let value = part.slice(eq + 1).trim();
    if (key === "filename*") {
      extended = decodeExtended(value);
    } else if (key === "filename") {
      if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
        value = value.slice(1, -1).replace(/\\(.)/g, "$1");
      }
      plain = value;
    }
  }
  const name = extended ?? plain;
  return name && name.trim() ? name.trim() : undefined;
}
