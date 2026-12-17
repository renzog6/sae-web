// filepath: sae-frontend/lib/types/domain/user.ts

import { Role } from "../shared/enums";

export interface User {
  id: number;
  email: string;
  name: string;
  username?: string | null;
  role: Role;
  preferences?: Record<string, any>;
  companyId: number;
  isActive?: boolean;
  lastLoginAt?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserDto {
  name: string;
  email: string;
  username?: string;
  password: string;
  role?: Role;
  preferences?: Record<string, any>;
  companyId?: number;
  isActive?: boolean;
}

export interface UpdateUserDto extends Partial<CreateUserDto> {
  deletedAt?: string;
}

/** Empresa propia habilitada para un usuario. */
export interface EnabledCompany {
  id: number;
  name: string;
  cuit: string;
}

/** Respuesta de `GET /users/me/companies` y `PUT /users/me/active-company`. */
export interface MyCompanies {
  companies: EnabledCompany[];
  /** Empresa activa guardada; null = "Todas". */
  activeCompanyId: number | null;
  defaultCompanyId: number;
}

/** Respuesta de `GET/PUT /users/:id/companies`. */
export interface UserCompanies {
  companies: EnabledCompany[];
  defaultCompanyId: number;
  /** Un ADMIN accede a todas las empresas propias. */
  isAdmin: boolean;
}
