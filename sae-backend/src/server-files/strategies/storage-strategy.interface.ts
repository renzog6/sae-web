// filepath: sae-backend/src/server-files/strategies/storage-strategy.interface.ts
import type { ServerFileType } from "../dto/server-file-type.enum";

/** Reglas de cada tipo de entidad que puede tener archivos. */
export interface StorageStrategy {
  readonly type: ServerFileType;

  /**
   * Verifica que la entidad exista y devuelve la empresa dueña (`null` si no
   * tiene). Lanza NotFoundException si no existe o está borrada.
   */
  getOwnerCompanyId(entityId: number): Promise<number | null>;

  /**
   * Carpeta de la entidad, relativa a STORAGE_ROOT (ej: `equipments/412`).
   * Se arma con el id, nunca con datos que cambian (nombre, patente, DNI).
   */
  getKeyPrefix(entityId: number): string;

  /** Relación de Prisma del archivo, ej: `{ equipmentId: 412 }`. */
  getPrismaRelation(entityId: number): {
    employeeId?: number;
    companyId?: number;
    equipmentId?: number;
  };
}
