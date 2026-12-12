// filepath: sae-frontend/lib/types/domain/equipment.ts

// Import shared types and enums
import { Inspection, EquipmentMaintenance } from "../shared/shared";
import { Brand } from "../shared/catalogs";
import { AxleType, EquipmentStatus, FuelType } from "../shared/enums";
import { Company } from "./company";
import { TirePositionConfig } from "./tire";

// ===== Axles DTOs =====

export interface CreateEquipmentAxleDto {
  equipmentId: number;
  order: number; // Eje 1, 2, 3...
  axleType: AxleType; // Enum
  wheelCount: number;
  description?: string;
  /** Medida de neumático que usa el eje */
  tireSizeId?: number | null;
}

export interface UpdateEquipmentAxleDto
  extends Partial<CreateEquipmentAxleDto> {}

export interface CreateAxleWithPositionsDto {
  axle: CreateEquipmentAxleDto;

  positions: Array<{
    positionKey: string; // Ej: "1L", "2R"
    side: string; // Ej: "left" | "right"
    isDual: boolean; // Simple o dual
  }>;
}

/** Referencia mínima a una medida de neumático */
export interface TireSizeRef {
  id: number;
  mainCode: string;
}

export interface SetAxleTireSizesDto {
  axles: Array<{ axleId: number; tireSizeId: number | null }>;
}

export interface CopyAxleTireSizesResult {
  data: EquipmentAxle[];
  /** Órdenes de eje copiados */
  copied: number[];
  skipped: Array<{ order: number; reason: string }>;
}

/** Resumen por equipo para la pantalla de asignaciones (GET /equipment-axles/summary/equipment) */
export interface EquipmentTireSummary {
  id: number;
  name: string | null;
  internalCode: string | null;
  licensePlate: string | null;
  year: number | null;
  type: { id: number; name: string } | null;
  model: { id: number; name: string; brand: { name: string } | null } | null;
  axleCount: number;
  positionCount: number;
  /** Ejes sin medida de neumático definida */
  axlesWithoutSize: number;
  /** Neumáticos montados en ruedas (asignaciones abiertas, sin auxilios) */
  mountedCount: number;
  /** Posiciones de auxilio (eje SPARE) y auxilios montados */
  spareCount: number;
  spareMountedCount: number;
}

// ===== Equipment Axle =====
export interface EquipmentAxle {
  id: number;
  equipmentId: number;
  order: number; // Eje 1, Eje 2, etc.
  axleType: AxleType;
  wheelCount: number;
  description?: string | null;
  /** Medida de neumático que usa el eje (la heredan sus posiciones) */
  tireSizeId?: number | null;
  tireSize?: TireSizeRef | null;
  createdAt: string;
  updatedAt: string;

  // Relations
  equipment: {
    id: number;
    name?: string | null;
    internalCode?: string | null;
  };
  tirePositions?: TirePositionConfig[];
}

// ===== Equipment domain types =====
export type EquipmentCategory = {
  id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO

  // Relations
  types?: EquipmentType[];
};

export type EquipmentType = {
  id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  categoryId?: number | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO

  // Relations
  category?: EquipmentCategory | null;
};

export type EquipmentModel = {
  id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  typeId?: number | null;
  brandId?: number | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO

  // Relations
  type?: EquipmentType | null;
  brand?: Brand | null;
  /** Versiones activas (incluidas en los listados de modelos) */
  versions?: EquipmentVersion[];
  _count?: { equipment: number };
};

/** Versión de un modelo: Hilux "4x4 DC", Scania G410 "A6X2". */
export type EquipmentVersion = {
  id: number;
  modelId: number;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive: boolean;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  _count?: { equipment: number };
};

// ===== Equipment (references to shared types left as unknown to avoid duplication) =====
export type Equipment = {
  id: number;
  internalCode?: string | null;
  name?: string | null;
  description?: string | null;
  observation?: string | null;
  year?: number | null;
  licensePlate?: string | null;
  chassis?: string | null;
  engine?: string | null;
  color?: string | null;
  fuelType?: FuelType | null;
  status: EquipmentStatus;
  isActive: boolean;
  createdAt: string; // ISO
  updatedAt: string; // ISO

  // Relations
  companyId?: number | null;
  company?: Company | null;

  parts?: EquipmentPart[];
  inspections?: Inspection[];
  maintenance?: EquipmentMaintenance[];

  categoryId?: number | null;
  category?: EquipmentCategory | null;

  typeId?: number | null;
  type?: EquipmentType | null;

  modelId?: number | null;
  model?: EquipmentModel | null;

  versionId?: number | null;
  version?: EquipmentVersion | null;

  /** Plantilla de ejes que originó la configuración actual */
  axleTemplateId?: number | null;
  axleTemplate?: { id: number; name: string } | null;
  /** Ejes con sus posiciones (incluidos en GET /equipment/:id) */
  EquipmentAxle?: EquipmentAxle[];
};

// ===== DTOs for API =====
export type CreateEquipmentCategoryDto = {
  name: string;
  code?: string;
  description?: string;
};

export type UpdateEquipmentCategoryDto = Partial<CreateEquipmentCategoryDto>;

export type CreateEquipmentTypeDto = {
  name: string;
  code?: string;
  description?: string;
  categoryId?: number;
};

export type UpdateEquipmentTypeDto = Partial<CreateEquipmentTypeDto>;

export type CreateEquipmentModelDto = {
  name: string;
  code?: string;
  description?: string;
  typeId?: number;
  brandId?: number;
};

export type UpdateEquipmentModelDto = Partial<CreateEquipmentModelDto>;

export type CreateEquipmentVersionDto = {
  modelId: number;
  name: string;
  code?: string;
  description?: string;
};

export type UpdateEquipmentVersionDto = Partial<
  Omit<CreateEquipmentVersionDto, "modelId">
>;

export type CreateEquipmentDto = {
  internalCode?: string;
  name?: string;
  description?: string;
  observation?: string;
  year?: number;
  licensePlate?: string;
  chassis?: string;
  engine?: string;
  color?: string;
  fuelType?: FuelType;
  status?: EquipmentStatus;
  companyId?: number;
  categoryId?: number;
  typeId?: number;
  modelId?: number | null;
  versionId?: number | null;
};

export type UpdateEquipmentDto = Partial<CreateEquipmentDto>;

// ===== Junction table types =====

export interface EquipmentModelPart {
  modelId: number;
  partId: number;
  createdAt: string;
  model: EquipmentModel;
  part: import("../shared/shared").Part;
}

export interface EquipmentPart {
  equipmentId: number;
  partId: number;
  quantity?: number | null;
  createdAt: string;
  part: import("../shared/shared").Part;
  equipment: Equipment;
}

// ===== DTOs for junction tables =====

export interface CreateEquipmentModelPartDto {
  modelId: number;
  partId: number;
}

export interface UpdateEquipmentModelPartDto
  extends Partial<CreateEquipmentModelPartDto> {}

export interface CreateEquipmentPartDto {
  equipmentId: number;
  partId: number;
  quantity?: number;
}

export interface UpdateEquipmentPartDto
  extends Partial<CreateEquipmentPartDto> {}
