// filepath: sae-backend/src/server-files/utils/file-signature.ts
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { open } from "fs/promises";

/** Tipo MIME que se guarda para cada extensión permitida. */
export const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain",
  ".csv": "text/csv",
};

const SNIFF_BYTES = 8192;

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length &&
  bytes.every((byte, i) => buf[offset + i] === byte);

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

const OLE_CFB = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]; // .doc, .xls
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // .docx, .xlsx

const SIGNATURE_CHECKS: Record<string, (buf: Buffer) => boolean> = {
  ".jpg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  ".jpeg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  ".png": (b) =>
    startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ".gif": (b) => startsWith(b, ascii("GIF87a")) || startsWith(b, ascii("GIF89a")),
  ".webp": (b) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
  // La especificación tolera basura antes de la cabecera (primer KB).
  ".pdf": (b) => b.subarray(0, 1024).includes("%PDF-"),
  ".doc": (b) => startsWith(b, OLE_CFB),
  ".xls": (b) => startsWith(b, OLE_CFB),
  ".docx": (b) => startsWith(b, ZIP),
  ".xlsx": (b) => startsWith(b, ZIP),
  // Texto: sin bytes nulos en el comienzo.
  ".txt": (b) => !b.includes(0),
  ".csv": (b) => !b.includes(0),
};

/**
 * Verifica que el contenido real coincida con la extensión (magic bytes) y
 * devuelve el tipo MIME a guardar. El MIME que manda el navegador no se usa:
 * lo decide la extensión del cliente y es fácil de falsificar.
 *
 * Devuelve `null` si la extensión no está permitida o el contenido no coincide.
 */
export async function detectAllowedMimeType(
  localPath: string,
  extension: string,
): Promise<string | null> {
  const check = SIGNATURE_CHECKS[extension];
  const mimeType = MIME_BY_EXTENSION[extension];
  if (!check || !mimeType) return null;

  const handle = await open(localPath, "r");
  try {
    const buffer = Buffer.alloc(SNIFF_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, SNIFF_BYTES, 0);
    if (bytesRead === 0) return null;
    return check(buffer.subarray(0, bytesRead)) ? mimeType : null;
  } finally {
    await handle.close();
  }
}

export function sha256OfFile(localPath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(localPath)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });
}

/**
 * Multer (busboy) entrega el nombre del archivo decodificado como latin1:
 * "ñandú.pdf" llega como "Ã±andÃº.pdf". Si los bytes forman UTF-8 válido, se
 * reinterpreta; si no, se deja como vino.
 */
export function decodeUploadedFilename(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name)) return name;
  const bytes = Buffer.from(name, "latin1");
  const decoded = bytes.toString("utf8");
  return Buffer.from(decoded, "utf8").equals(bytes) ? decoded : name;
}
