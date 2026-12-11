// filepath: sae-backend/src/server-files/constants/allowed-file-types.ts
import { MIME_BY_EXTENSION } from "../utils/file-signature";

/**
 * Extensiones permitidas. La lista sale de MIME_BY_EXTENSION, que además fija
 * el MIME guardado; el contenido se verifica con magic bytes al subir.
 */
export const ALLOWED_EXTENSIONS = Object.keys(MIME_BY_EXTENSION);

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
