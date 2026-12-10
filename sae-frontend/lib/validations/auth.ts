// filepath: sae-frontend/lib/validations/auth.ts
import { z } from "zod";
import { Role } from "@/lib/types/shared/enums";

// El login sólo exige que haya contraseña: la política de longitud se valida al
// crearla, no al ingresar (no hay que filtrar reglas ni bloquear cuentas viejas).
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Ingresá tu email")
    .email("Revisá el formato del email"),
  password: z.string().min(1, "Ingresá tu contraseña"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const userSchema = z.object({
  name: z
    .string()
    .min(1, "El nombre es requerido")
    .min(2, "El nombre debe tener al menos 2 caracteres"),
  email: z
    .string()
    .min(1, "El email es requerido")
    .email("Formato de email inválido"),
  username: z.string().optional(),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
  role: z.nativeEnum(Role),
  preferences: z.string().optional(),
  companyId: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  name: z
    .string()
    .min(1, "El nombre es requerido")
    .min(2, "El nombre debe tener al menos 2 caracteres"),
  email: z
    .string()
    .min(1, "El email es requerido")
    .email("Formato de email inválido"),
  username: z.string().optional(),
  password: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres")
    .optional(), // Permite string vacío
  role: z.nativeEnum(Role),
  preferences: z.record(z.string(), z.any()).optional(),
  companyId: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
  deletedAt: z.string().optional(),
});

export type UserFormData = z.infer<typeof userSchema>;
export type UpdateUserFormData = z.infer<typeof updateUserSchema>;
