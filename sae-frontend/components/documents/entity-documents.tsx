// filepath: sae-frontend/components/documents/entity-documents.tsx
"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Download, Eye, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { SimpleCell, SimpleTable } from "@/components/data-table";
import { TabSkeleton } from "@/components/employees/employee-tab";
import {
  EmptyState,
  PanelCard,
  QueryErrorState,
  StatusBadge,
} from "@/components/treasury/treasury-ui";
import { useServerFiles } from "@/lib/hooks/useServerFiles";
import type {
  EntityType,
  ServerFile,
  ServerFileCategory,
} from "@/lib/types/domain/server-file";
import type { ServerFileQueryParams } from "@/lib/api/server-files/server-files.service";
import { formatDate } from "@/lib/utils/date";
import {
  formatFileSize,
  getExpiryStatus,
  isPreviewableFile,
  serverFileCategoryLabels,
} from "@/lib/utils/server-file";
import { FilePreviewDialog, FileThumbnail, getFileIcon } from "./file-preview";
import { UploadDocumentDialog } from "./upload-document-dialog";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

const EMPTY: ServerFile[] = [];

const FILTER_BY_ENTITY: Record<EntityType, keyof ServerFileQueryParams> = {
  EMPLOYEE: "employeeId",
  COMPANY: "companyId",
  EQUIPMENT: "equipmentId",
};

export interface EntityDocumentsProps {
  entityType: EntityType;
  entityId: number;
  title?: string;
  description?: string;
  emptyText?: string;
  /** Tipos de documento que se ofrecen al subir. Con uno solo no hay selector ni columna. */
  categories?: ServerFileCategory[];
  defaultCategory?: ServerFileCategory;
  descriptionPlaceholder?: string;
  /** Muestra las fotos (tipo PHOTO) como galería arriba de la tabla. */
  photoGallery?: boolean;
}

/**
 * Documentos de una entidad (empleado, empresa o equipo): lista, filtro por
 * tipo, galería de fotos, vista previa, descarga, subida y borrado lógico
 * (sólo ADMIN, igual que el backend).
 */
export function EntityDocuments({
  entityType,
  entityId,
  title = "Documentos",
  description,
  emptyText = "Todavía no hay documentos.",
  categories = ["OTHER"],
  defaultCategory = categories[0],
  descriptionPlaceholder,
  photoGallery = false,
}: EntityDocumentsProps) {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { useGetAll, useDelete, useDownload } = useServerFiles();
  const { data, isLoading, error } = useGetAll({
    [FILTER_BY_ENTITY[entityType]]: entityId,
  });
  const deleteMutation = useDelete();
  const downloadMutation = useDownload();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ServerFile | null>(null);
  const [preview, setPreview] = useState<ServerFile | null>(null);
  const [filter, setFilter] = useState<ServerFileCategory | "ALL">("ALL");

  const documents = data?.data ?? EMPTY;
  const showCategory = categories.length > 1;

  const presentCategories = useMemo(
    () => [...new Set(documents.map((d) => d.category))],
    [documents],
  );
  const activeFilter =
    filter !== "ALL" && presentCategories.includes(filter) ? filter : "ALL";
  const visible =
    activeFilter === "ALL"
      ? documents
      : documents.filter((d) => d.category === activeFilter);
  const photos = photoGallery ? visible.filter((d) => d.category === "PHOTO") : EMPTY;
  const rows = photoGallery ? visible.filter((d) => d.category !== "PHOTO") : visible;
  const showExpiry = rows.some((d) => d.expiresAt);

  const handleDownload = (doc: ServerFile) =>
    downloadMutation.mutate(
      { documentId: doc.id, filename: doc.filename },
      {
        onError: (e) =>
          toast.error("No se pudo descargar el documento", {
            description: errorMessage(e),
          }),
      },
    );

  const open = (doc: ServerFile) =>
    isPreviewableFile(doc) ? setPreview(doc) : handleDownload(doc);

  if (isLoading) return <TabSkeleton rows={3} />;

  return (
    <PanelCard
      title={title}
      description={description}
      actions={
        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="mr-1.5 h-4 w-4" />
          Subir documento
        </Button>
      }
    >
      {error ? (
        <QueryErrorState error={error} />
      ) : documents.length === 0 ? (
        <EmptyState>{emptyText}</EmptyState>
      ) : (
        <div className="space-y-4">
          {showCategory && presentCategories.length > 1 && (
            <div
              role="group"
              aria-label="Filtrar por tipo"
              className="flex flex-wrap gap-2"
            >
              {(["ALL", ...presentCategories] as const).map((value) => {
                const count =
                  value === "ALL"
                    ? documents.length
                    : documents.filter((d) => d.category === value).length;
                return (
                  <Button
                    key={value}
                    size="sm"
                    variant={activeFilter === value ? "default" : "outline"}
                    aria-pressed={activeFilter === value}
                    onClick={() => setFilter(value)}
                  >
                    {value === "ALL" ? "Todos" : serverFileCategoryLabels[value]}
                    <span className="ml-1.5 tabular-nums opacity-70">{count}</span>
                  </Button>
                );
              })}
            </div>
          )}

          {photos.length > 0 && (
            <ul
              aria-label="Fotos"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
            >
              {photos.map((photo) => (
                <li key={photo.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => open(photo)}
                    className="block aspect-[4/3] w-full overflow-hidden rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Ver ${photo.description || photo.filename}`}
                  >
                    <FileThumbnail
                      file={photo}
                      className="transition-transform group-hover:scale-105"
                    />
                  </button>
                  <div className="mt-1 flex items-start justify-between gap-1">
                    <p
                      className="min-w-0 truncate text-xs text-muted-foreground"
                      title={photo.description || photo.filename}
                    >
                      {photo.description || formatDate(photo.uploadedAt)}
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label={`Quitar ${photo.filename}`}
                        title="Quitar"
                        onClick={() => setToDelete(photo)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {rows.length > 0 && (
            <SimpleTable
              minWidth={640}
              headers={[
                "Documento",
                ...(showCategory ? ["Tipo"] : []),
                "Fecha",
                ...(showExpiry ? ["Vence"] : []),
                { label: "Tamaño", align: "right" as const },
                "Subido",
                { label: "", srLabel: "Acciones" },
              ]}
            >
              {rows.map((doc) => {
                const FileIcon = getFileIcon(doc.mimetype);
                const expiry = getExpiryStatus(doc.expiresAt);
                return (
                  <tr key={doc.id}>
                    <SimpleCell>
                      <button
                        type="button"
                        onClick={() => open(doc)}
                        className="flex items-center gap-3 text-left hover:underline"
                      >
                        <FileIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {doc.description || doc.filename}
                          </span>
                          {doc.description && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {doc.filename}
                            </span>
                          )}
                        </span>
                      </button>
                    </SimpleCell>
                    {showCategory && (
                      <SimpleCell className="whitespace-nowrap">
                        {serverFileCategoryLabels[doc.category]}
                      </SimpleCell>
                    )}
                    <SimpleCell className="whitespace-nowrap">
                      {formatDate(doc.documentDate)}
                    </SimpleCell>
                    {showExpiry && (
                      <SimpleCell className="whitespace-nowrap">
                        {doc.expiresAt ? (
                          <span className="inline-flex items-center gap-2">
                            {formatDate(doc.expiresAt)}
                            {expiry === "expired" && (
                              <StatusBadge tone="danger">Vencido</StatusBadge>
                            )}
                            {expiry === "soon" && (
                              <StatusBadge tone="warning">Por vencer</StatusBadge>
                            )}
                          </span>
                        ) : (
                          "-"
                        )}
                      </SimpleCell>
                    )}
                    <SimpleCell className="text-right tabular-nums">
                      {formatFileSize(doc.size)}
                    </SimpleCell>
                    <SimpleCell className="whitespace-nowrap">
                      <span className="block">{formatDate(doc.uploadedAt)}</span>
                      {doc.uploadedByName && (
                        <span className="block text-xs text-muted-foreground">
                          {doc.uploadedByName}
                        </span>
                      )}
                    </SimpleCell>
                    <SimpleCell className="whitespace-nowrap text-right">
                      {isPreviewableFile(doc) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Ver ${doc.filename}`}
                          title="Ver"
                          onClick={() => setPreview(doc)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Descargar ${doc.filename}`}
                        title="Descargar"
                        disabled={downloadMutation.isPending}
                        onClick={() => handleDownload(doc)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Quitar ${doc.filename}`}
                          title="Quitar"
                          onClick={() => setToDelete(doc)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </SimpleCell>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </div>
      )}

      <UploadDocumentDialog
        entityType={entityType}
        entityId={entityId}
        categories={categories}
        defaultCategory={defaultCategory}
        descriptionPlaceholder={descriptionPlaceholder}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
      />

      <FilePreviewDialog
        file={preview}
        onOpenChange={(next) => !next && setPreview(null)}
        onDownload={handleDownload}
      />

      <DeleteConfirmationDialog
        open={toDelete != null}
        onOpenChange={(next) => !next && setToDelete(null)}
        title="Quitar documento"
        description={
          toDelete
            ? `¿Querés quitar "${toDelete.filename}"? El archivo físico se conserva, pero deja de aparecer y no se puede descargar desde la aplicación.`
            : ""
        }
        confirmText="Quitar"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!toDelete) return;
          deleteMutation.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success("Documento quitado", {
                description: "El archivo físico se conservó en el almacenamiento.",
              });
              setToDelete(null);
            },
            onError: (e) =>
              toast.error("No se pudo quitar el documento", {
                description: errorMessage(e),
              }),
          });
        }}
      />
    </PanelCard>
  );
}

/** Tipos de documento de un equipo, en el orden del selector. */
export const EQUIPMENT_DOCUMENT_CATEGORIES: ServerFileCategory[] = [
  "TITLE",
  "PURCHASE_INVOICE",
  "SALE_INVOICE",
  "PHOTO",
  "INSURANCE",
  "TECHNICAL_INSPECTION",
  "MANUAL",
  "OTHER",
];

