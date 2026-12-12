// filepath: sae-frontend/lib/utils/server-file.ts
import type { ServerFile, ServerFileCategory } from "@/lib/types/domain/server-file";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Mismas extensiones que acepta el backend (`file-signature.ts`). */
export const ACCEPTED_FILE_EXTENSIONS =
  ".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv";

export const serverFileCategoryLabels: Record<ServerFileCategory, string> = {
  TITLE: "Título",
  PURCHASE_INVOICE: "Factura de compra",
  SALE_INVOICE: "Factura de venta",
  PHOTO: "Foto",
  INSURANCE: "Seguro",
  TECHNICAL_INSPECTION: "VTV / RTO",
  MANUAL: "Manual",
  CONTRACT: "Contrato",
  OTHER: "Otro",
};

/** Tipos que tienen vencimiento. */
export const CATEGORIES_WITH_EXPIRY: ServerFileCategory[] = [
  "INSURANCE",
  "TECHNICAL_INSPECTION",
];

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export const isImageFile = (file: Pick<ServerFile, "mimetype">) =>
  file.mimetype.startsWith("image/");

/** Se puede ver dentro de la aplicación (imágenes y PDF). */
export const isPreviewableFile = (file: Pick<ServerFile, "mimetype">) =>
  isImageFile(file) || file.mimetype === "application/pdf";

export type ExpiryStatus = "expired" | "soon" | "ok";

/** Días antes del vencimiento en que se avisa "por vencer". */
export const EXPIRY_WARNING_DAYS = 30;

/** Estado de un vencimiento (`YYYY-MM-DD` o ISO a medianoche UTC). */
export function getExpiryStatus(
  expiresAt?: string | null,
  today: Date = new Date(),
): ExpiryStatus | null {
  if (!expiresAt) return null;
  const [y, m, d] = expiresAt.slice(0, 10).split("-").map(Number);
  const expiry = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((expiry.getTime() - start.getTime()) / 86_400_000);
  if (days < 0) return "expired";
  if (days <= EXPIRY_WARNING_DAYS) return "soon";
  return "ok";
}
