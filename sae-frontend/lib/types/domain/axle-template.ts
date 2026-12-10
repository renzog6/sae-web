// filepath: sae-frontend/lib/types/domain/axle-template.ts
import type { AxleType, TirePosition, TireSide } from "@/lib/types/shared/enums";
import type { EquipmentAxle, TireSizeRef } from "@/lib/types/domain/equipment";
import type { TirePositionConfig } from "@/lib/types/domain/tire";

export interface AxleTemplatePosition {
  id: number;
  templateAxleId: number;
  positionNumber: number | null;
  positionKey: TirePosition;
  side: TireSide;
  isDual: boolean;
}

export interface AxleTemplateAxle {
  id: number;
  templateId: number;
  order: number;
  axleType: AxleType;
  wheelCount: number;
  description?: string | null;
  tireSizeId?: number | null;
  tireSize?: TireSizeRef | null;
  positions: AxleTemplatePosition[];
}

export interface AxleTemplate {
  id: number;
  code?: string | null;
  name: string;
  description?: string | null;
  equipmentTypeId?: number | null;
  equipmentType?: { id: number; name: string } | null;
  isActive: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  axles: AxleTemplateAxle[];
  _count?: { equipment: number };
}

export interface AxleTemplatePositionInput {
  positionKey: TirePosition;
  side: TireSide;
  isDual?: boolean;
}

export interface AxleTemplateAxleInput {
  axleType: AxleType;
  description?: string;
  /** Medida sugerida; se copia al equipo al aplicar */
  tireSizeId?: number | null;
  /** Orden físico izquierda → derecha */
  positions: AxleTemplatePositionInput[];
}

export interface CreateAxleTemplateDto {
  code?: string | null;
  name: string;
  description?: string;
  equipmentTypeId?: number | null;
  /** Ejes de adelante hacia atrás */
  axles: AxleTemplateAxleInput[];
}

export type UpdateAxleTemplateDto = Partial<CreateAxleTemplateDto> & {
  isActive?: boolean;
};

export interface AxleTemplateQueryParams {
  page?: number;
  limit?: number;
  q?: string;
  equipmentTypeId?: number;
  deleted?: "exclude" | "include" | "only";
}

export interface ApplyAxleTemplateResult {
  equipmentId: number;
  axleTemplateId: number;
  replaced: boolean;
  axles: (EquipmentAxle & { tirePositions: TirePositionConfig[] })[];
}
