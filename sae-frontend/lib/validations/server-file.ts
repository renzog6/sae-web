// filepath: sae-frontend/lib/validations/server-file.ts
import { z } from "zod";
import { MAX_UPLOAD_BYTES, formatFileSize } from "@/lib/utils/server-file";

const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Fecha inválida")
  .optional();

export const uploadServerFileSchema = z
  .object({
    category: z.enum([
      "TITLE",
      "PURCHASE_INVOICE",
      "SALE_INVOICE",
      "PHOTO",
      "INSURANCE",
      "TECHNICAL_INSPECTION",
      "MANUAL",
      "CONTRACT",
      "OTHER",
    ]),
    description: z
      .string()
      .trim()
      .max(191, "La descripción no puede exceder 191 caracteres")
      .optional(),
    documentDate: optionalDate,
    expiresAt: optionalDate,
  })
  .refine(
    (data) =>
      !data.documentDate || !data.expiresAt || data.expiresAt >= data.documentDate,
    {
      path: ["expiresAt"],
      message: "El vencimiento no puede ser anterior a la fecha del documento",
    },
  );

export const getFileSizeError = (file: File | null): string | null => {
  if (!file) return null;
  if (file.size > MAX_UPLOAD_BYTES) {
    return `El archivo es demasiado grande. Tamaño máximo: ${formatFileSize(MAX_UPLOAD_BYTES)}`;
  }
  return null;
};

export type UploadServerFileFormData = z.infer<typeof uploadServerFileSchema>;
