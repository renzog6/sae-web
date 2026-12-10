// filepath: sae-frontend/app/employees/[id]/documents/page.tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Download, File, FileText, Image, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog } from "@/components/ui/form-dialog";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { SimpleCell, SimpleTable } from "@/components/data-table";
import { TabSkeleton } from "@/components/employees/employee-tab";
import {
  EmptyState,
  PanelCard,
  QueryErrorState,
} from "@/components/treasury/treasury-ui";
import { useServerFiles } from "@/lib/hooks/useServerFiles";
import { useEmployeeId } from "@/lib/hooks/useEmployeeId";
import type { ServerFile } from "@/lib/types/domain/server-file";
import {
  uploadServerFileSchema,
  type UploadServerFileFormData,
  getFileSizeError,
} from "@/lib/validations/server-file";
import { formatDate } from "@/lib/utils/date";

function getFileIcon(mimetype: string) {
  if (mimetype.startsWith("image/")) return Image;
  if (mimetype.includes("pdf")) return FileText;
  return File;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

const EMPTY_DOCUMENTS: ServerFile[] = [];

export default function EmployeeDocumentsPage() {
  const id = useEmployeeId();
  const { useGetAll, useDelete, useDownload } = useServerFiles();
  const {
    data: documentsData,
    isLoading,
    error,
  } = useGetAll({ employeeId: id });
  const deleteMutation = useDelete();
  const downloadMutation = useDownload();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ServerFile | null>(null);

  const documents = documentsData?.data ?? EMPTY_DOCUMENTS;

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

  if (isLoading) return <TabSkeleton rows={3} />;

  return (
    <PanelCard
      title="Documentos"
      description="Archivos del legajo del empleado."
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
        <EmptyState>Todavía no hay documentos en el legajo.</EmptyState>
      ) : (
        <SimpleTable
          minWidth={560}
          headers={[
            "Documento",
            "Tipo",
            { label: "Tamaño", align: "right" },
            "Subido",
            { label: "", srLabel: "Acciones" },
          ]}
        >
          {documents.map((doc) => {
            const FileIcon = getFileIcon(doc.mimetype);
            return (
              <tr key={doc.id}>
                <SimpleCell>
                  <div className="flex items-center gap-3">
                    <FileIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="font-medium">{doc.description || doc.filename}</p>
                      {doc.description && (
                        <p className="truncate text-xs text-muted-foreground">
                          {doc.filename}
                        </p>
                      )}
                    </div>
                  </div>
                </SimpleCell>
                <SimpleCell className="text-muted-foreground">{doc.mimetype}</SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  {formatFileSize(doc.size)}
                </SimpleCell>
                <SimpleCell className="whitespace-nowrap">
                  {formatDate(doc.uploadedAt)}
                </SimpleCell>
                <SimpleCell className="whitespace-nowrap text-right">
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
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Quitar ${doc.filename}`}
                    title="Quitar del legajo"
                    onClick={() => setToDelete(doc)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </SimpleCell>
              </tr>
            );
          })}
        </SimpleTable>
      )}

      <UploadDocumentDialog
        employeeId={id}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
      />

      <DeleteConfirmationDialog
        open={toDelete != null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Quitar documento"
        description={
          toDelete
            ? `¿Querés quitar "${toDelete.filename}" del legajo? El archivo físico se conserva, pero deja de aparecer y no se puede descargar desde la aplicación.`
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

function UploadDocumentDialog({
  employeeId,
  open,
  onOpenChange,
}: {
  employeeId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uploadMutation = useServerFiles().useUpload();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileSizeError, setFileSizeError] = useState<string | null>(null);
  const form = useForm<UploadServerFileFormData>({
    resolver: zodResolver(uploadServerFileSchema),
    defaultValues: { description: "" },
  });

  const close = () => {
    setSelectedFile(null);
    setFileSizeError(null);
    form.reset();
    onOpenChange(false);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    const sizeError = file ? getFileSizeError(file) : null;
    setFileSizeError(sizeError);
    setSelectedFile(sizeError ? null : file);
  };

  const handleUpload = (data: UploadServerFileFormData) => {
    if (!selectedFile) return;
    uploadMutation.mutate(
      {
        file: selectedFile,
        description: data.description,
        entityType: "EMPLOYEE",
        entityId: employeeId,
      },
      {
        onSuccess: () => {
          toast.success("Documento subido");
          close();
        },
        onError: (e) =>
          toast.error("No se pudo subir el documento", {
            description: errorMessage(e),
          }),
      },
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Subir documento"
      description="Elegí un archivo (máximo 10 MB) y agregá una descripción."
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleUpload)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="employee-document-file">Archivo</Label>
            <Input
              id="employee-document-file"
              type="file"
              onChange={handleFileSelect}
              accept="image/*,.pdf,.doc,.docx,.txt"
            />
            {fileSizeError ? (
              <p className="text-sm text-destructive">{fileSizeError}</p>
            ) : (
              selectedFile && (
                <p className="text-xs text-muted-foreground">
                  {selectedFile.name} ({formatFileSize(selectedFile.size)})
                </p>
              )
            )}
          </div>
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Por ejemplo: DNI frente y dorso"
                    rows={3}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!selectedFile || uploadMutation.isPending}>
              {uploadMutation.isPending ? "Subiendo…" : "Subir"}
            </Button>
          </div>
        </form>
      </Form>
    </FormDialog>
  );
}
