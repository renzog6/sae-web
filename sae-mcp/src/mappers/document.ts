import { DOCUMENT_CATEGORY, labelOf } from "./enums.js";
import { compact, type Raw } from "./raw.js";

export function mapDocument(raw: Raw) {
  const duenio = raw.employeeId
    ? { empleadoId: raw.employeeId }
    : raw.companyId
      ? { empresaId: raw.companyId }
      : raw.equipmentId
        ? { equipoId: raw.equipmentId }
        : undefined;
  return compact({
    id: raw.id,
    nombre: raw.filename,
    categoria: labelOf(DOCUMENT_CATEGORY, raw.category),
    tamanioBytes: raw.size,
    tipoMime: raw.mimetype,
    subidoEl: raw.uploadedAt,
    subidoPor: raw.uploadedByName,
    fechaDocumento: raw.documentDate,
    vence: raw.expiresAt,
    descripcion: raw.description,
    duenio,
  });
}
