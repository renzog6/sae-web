// filepath: sae-frontend/lib/api/server-files/server-files.service.ts
import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import { ApiErrorHandler } from "@/lib/utils/api-error-handler";

import type {
    BaseQueryParams,
    PaginatedResponse,
    ApiResponse,
} from "@/lib/types/core/api";

import type {
    ServerFile,
    ServerFileCategory,
    DocumentAuditLog,
    UploadServerFileData,
    CreateServerFileDto,
    UpdateServerFileDto,
} from "@/lib/types/domain/server-file";

import { QueryBuilder } from "@/lib/api/queryBuilder";

export interface ServerFileQueryParams extends BaseQueryParams {
    employeeId?: number;
    companyId?: number;
    equipmentId?: number;
    category?: ServerFileCategory;
}

class ServerFilesServiceClass extends BaseApiService<
    ServerFile,
    CreateServerFileDto,
    UpdateServerFileDto
> {
    protected basePath = "/server-files";

    /**
     * Override: GET ALL with special filters
     */
    async getAll(
        filter?: ServerFileQueryParams
    ): Promise<PaginatedResponse<ServerFile>> {
        return ApiErrorHandler.handleApiCall(
            async () => {
                const { employeeId, companyId, equipmentId, category, ...baseFilter } =
                    filter ?? {};
                const baseUrl = QueryBuilder.buildUrl(this.basePath, baseFilter);

                const specificParams = {
                    employeeId,
                    companyId,
                    equipmentId,
                    category,
                };

                const specificQuery = QueryBuilder.buildSpecific(specificParams);
                const finalUrl = QueryBuilder.combineUrls(baseUrl, specificQuery);

                return ApiClient.get<PaginatedResponse<ServerFile>>(finalUrl);
            },
            this.constructor.name,
            "getAll",
            { filter }
        );
    }

    /**
     * UPLOAD with FormData
     */
    async upload(data: UploadServerFileData): Promise<ServerFile> {
        return ApiErrorHandler.handleApiCall(
            async () => {
                const formData = new FormData();

                formData.append("file", data.file);
                formData.append("entityType", data.entityType);
                formData.append("entityId", String(data.entityId));

                if (data.description) formData.append("description", data.description);
                if (data.category) formData.append("category", data.category);
                if (data.documentDate) formData.append("documentDate", data.documentDate);
                if (data.expiresAt) formData.append("expiresAt", data.expiresAt);

                const res = await ApiClient.post<ApiResponse<ServerFile>>(
                    `${this.basePath}/upload`,
                    formData
                );
                return res.data;
            },
            this.constructor.name,
            "upload",
            { data }
        );
    }

    async getAuditLog(): Promise<DocumentAuditLog[]> {
        return ApiErrorHandler.handleApiCall(
            async () => {
                const response = await ApiClient.get<
                    DocumentAuditLog[] | ApiResponse<DocumentAuditLog[]>
                >(`${this.basePath}/audit`);
                return Array.isArray(response) ? response : response.data;
            },
            this.constructor.name,
            "getAuditLog"
        );
    }

    /**
     * DOWNLOAD
     */
    async downloadById(id: number, filename?: string): Promise<void> {
        // If filename is not provided, we might rely on content-disposition or just a default
        const name = filename || `file_${id}`;
        return this.downloadFile(`${id}/download`, name);
    }

    /**
     * Contenido para mostrar dentro de la página (imágenes y PDF).
     */
    async getContentBlob(id: number): Promise<Blob> {
        return ApiErrorHandler.handleApiCall(
            () => ApiClient.getBlob(`${this.basePath}/${id}/content`),
            this.constructor.name,
            "getContentBlob",
            { id }
        );
    }

    /**
     * Preview in new tab
     */
    async preview(id: number): Promise<void> {
        return this.openInNewTab(`${id}/content`);
    }

    private async downloadFile(relativePath: string, filename: string) {
        return super.download(relativePath, filename);
    }
}

export const ServerFilesService = new ServerFilesServiceClass();
