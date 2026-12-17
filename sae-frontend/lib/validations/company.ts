// file: sae-frontend/lib/validations/company.ts
import { z } from "zod";

// ===== Business Categories =====
export const BusinessCategorySchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(60),
  code: z.string().max(50).optional(),
  information: z.string().max(255).optional(),
});
export type BusinessCategoryFormData = z.infer<typeof BusinessCategorySchema>;
export const UpdateBusinessCategorySchema = BusinessCategorySchema.partial();
export type UpdateBusinessCategoryFormData = z.infer<
  typeof UpdateBusinessCategorySchema
>;

// ===== Company =====
export const CompanyAddressSchema = z.object({
  id: z.number().optional(),
  street: z.string().optional(),
  number: z.string().optional(),
  floor: z.string().optional(),
  apartment: z.string().optional(),
  postalCode: z.string().optional(),
  neighborhood: z.string().optional(),
  reference: z.string().optional(),
  cityId: z.number(),
});

export const CompanySchema = z.object({
  cuit: z
    .string()
    .min(1, "CUIT requerido")
    .max(13, "CUIT debe tener máximo 13 caracteres")
    .regex(/^\d{2}-\d{8}-\d{1}$/, "El formato de CUIT debe ser XX-XXXXXXXX-X"),
  name: z.string().min(1, "Nombre requerido").max(150),
  businessName: z.string().optional(),
  information: z.string().optional(),
  businessCategoryIds: z.array(z.number()).optional(),
  isOwn: z.boolean().optional(),
  address: CompanyAddressSchema.optional(),
});
export type CompanyFormData = z.infer<typeof CompanySchema>;
export const UpdateCompanySchema = CompanySchema.partial();
export type UpdateCompanyFormData = z.infer<typeof UpdateCompanySchema>;
