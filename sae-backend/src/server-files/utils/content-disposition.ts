// filepath: sae-backend/src/server-files/utils/content-disposition.ts

/**
 * Header Content-Disposition (RFC 6266) con nombre ASCII de respaldo y el
 * nombre real en UTF-8 (`filename*`), para acentos y eñes.
 */
export function buildContentDisposition(
  filename: string,
  type: "inline" | "attachment",
): string {
  const fallback = filename
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
