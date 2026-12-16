import { normalize } from "node:path";

const MAX_NAME = 100;

/** Texto → ASCII en minúsculas con [a-z0-9-] (sin separadores ni puntos). */
function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Nombre de archivo seguro y legible: ASCII, minúsculas, [a-z0-9._-], máximo 100
 * caracteres, conserva la extensión. Nunca tiene separadores de ruta ni "..".
 */
export function safeFileName(name: string | undefined, fallback = "archivo"): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  let stem = base;
  let ext = "";
  if (dot > 0) {
    const candidate = slug(base.slice(dot + 1));
    if (candidate && candidate.length <= 10 && !candidate.includes("-")) {
      ext = candidate;
      stem = base.slice(0, dot);
    }
  }
  let s = slug(stem) || slug(fallback) || "archivo";
  const room = MAX_NAME - (ext ? ext.length + 1 : 0);
  s = s.slice(0, room).replace(/-+$/g, "") || "archivo";
  const out = ext ? `${s}.${ext}` : s;
  return out.includes("..") ? out.replace(/\.{2,}/g, ".") : out;
}

/** Un solo segmento de directorio seguro (para el nombre del cliente). */
export function safeSegment(name: string): string {
  return slug(name).slice(0, 50) || "cliente";
}

/** ¿La ruta relativa se queda dentro de la base? (defensa en profundidad) */
export function isInside(baseDir: string, relative: string): boolean {
  const n = normalize(relative);
  return !n.startsWith("..") && !n.startsWith("/") && !/^[A-Za-z]:/.test(n);
}

/** Extensión conocida a partir del tipo MIME (cuando el backend no manda nombre). */
export function extensionForMime(mime: string): string {
  const map: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "text/plain": "txt",
    "text/csv": "csv",
  };
  return map[mime] ?? "";
}
