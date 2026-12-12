
export type ServerFileCategory =
    | "TITLE"
    | "PURCHASE_INVOICE"
    | "SALE_INVOICE"
    | "PHOTO"
    | "INSURANCE"
    | "TECHNICAL_INSPECTION"
    | "MANUAL"
    | "CONTRACT"
    | "OTHER";

export interface ServerFile {
    id: number;
    filename: string;
    mimetype: string;
    size: number;
    sha256?: string | null;
    category: ServerFileCategory;
    description?: string | null;
    /** Fecha del documento (YYYY-MM-DD a medianoche UTC). */
    documentDate?: string | null;
    /** Vencimiento (seguro, VTV/RTO). */
    expiresAt?: string | null;
    uploadedAt: string;
    uploadedById?: number | null;
    uploadedByName?: string | null;
    isActive: boolean;
    deletedAt?: string | null;
    // Relations (optional in frontend response usually)
    employeeId?: number | null;
    companyId?: number | null;
    equipmentId?: number | null;
}

export interface DocumentAuditLog {
    id: number;
    action: "LOGICAL_DELETE";
    serverFileId: number;
    filename: string;
    mimetype: string;
    size: number;
    description?: string | null;
    employeeId?: number | null;
    companyId?: number | null;
    equipmentId?: number | null;
    eventDate: string;
}

export type EntityType = "EMPLOYEE" | "COMPANY" | "EQUIPMENT";

export interface UploadServerFileData {
    file: File;
    description?: string;
    category?: ServerFileCategory;
    documentDate?: string;
    expiresAt?: string;
    entityType: EntityType;
    entityId: number;
}

export interface CreateServerFileDto {
    filename: string;
    mimetype: string;
    size: number;
    description?: string;
    entityType: EntityType;
    entityId: number;
}

export interface UpdateServerFileDto extends Partial<CreateServerFileDto> { }
