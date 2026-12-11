// filepath: sae-frontend/components/documents/upload-document-dialog.tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { controlClassName } from "@/components/treasury/treasury-ui";
import { useServerFiles } from "@/lib/hooks/useServerFiles";
import type {
  EntityType,
  ServerFileCategory,
} from "@/lib/types/domain/server-file";
import {
  getFileSizeError,
  uploadServerFileSchema,
  type UploadServerFileFormData,
} from "@/lib/validations/server-file";
import {
  ACCEPTED_FILE_EXTENSIONS,
  CATEGORIES_WITH_EXPIRY,
  formatFileSize,
  serverFileCategoryLabels,
} from "@/lib/utils/server-file";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

export function UploadDocumentDialog({
  entityType,
  entityId,
  categories,
  defaultCategory,
  descriptionPlaceholder,
  open,
  onOpenChange,
}: {
  entityType: EntityType;
  entityId: number;
  /** Tipos a ofrecer. Con uno solo, no se muestra el selector. */
  categories: ServerFileCategory[];
  defaultCategory: ServerFileCategory;
  descriptionPlaceholder?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uploadMutation = useServerFiles().useUpload();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const form = useForm<UploadServerFileFormData>({
    resolver: zodResolver(uploadServerFileSchema),
    defaultValues: {
      category: defaultCategory,
      description: "",
      documentDate: "",
      expiresAt: "",
    },
  });
  const category = form.watch("category");
  const hasExpiry = CATEGORIES_WITH_EXPIRY.includes(category);
  const isPhoto = category === "PHOTO";

  const close = () => {
    setSelectedFile(null);
    setFileError(null);
    form.reset();
    onOpenChange(false);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    const sizeError = file ? getFileSizeError(file) : null;
    setFileError(sizeError);
    setSelectedFile(sizeError ? null : file);
  };

  const handleUpload = (data: UploadServerFileFormData) => {
    if (!selectedFile) {
      setFileError("Elegí un archivo");
      return;
    }
    uploadMutation.mutate(
      {
        file: selectedFile,
        entityType,
        entityId,
        category: data.category,
        description: data.description || undefined,
        documentDate: isPhoto ? undefined : data.documentDate || undefined,
        expiresAt: hasExpiry ? data.expiresAt || undefined : undefined,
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

  const fileInputId = `${entityType.toLowerCase()}-document-file`;

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Subir documento"
      description={`Imágenes, PDF o documentos de oficina, de hasta ${formatFileSize(10 * 1024 * 1024)}.`}
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleUpload)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={fileInputId}>Archivo</Label>
            <Input
              id={fileInputId}
              type="file"
              onChange={handleFileSelect}
              accept={isPhoto ? "image/*" : ACCEPTED_FILE_EXTENSIONS}
              disabled={uploadMutation.isPending}
            />
            {fileError ? (
              <p className="text-sm text-destructive">{fileError}</p>
            ) : (
              selectedFile && (
                <p className="text-xs text-muted-foreground">
                  {selectedFile.name} ({formatFileSize(selectedFile.size)})
                </p>
              )
            )}
          </div>

          {categories.length > 1 && (
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de documento</FormLabel>
                  <FormControl>
                    <select
                      className={controlClassName}
                      disabled={uploadMutation.isPending}
                      {...field}
                    >
                      {categories.map((value) => (
                        <option key={value} value={value}>
                          {serverFileCategoryLabels[value]}
                        </option>
                      ))}
                    </select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción (opcional)</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder={descriptionPlaceholder}
                    rows={2}
                    disabled={uploadMutation.isPending}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {!isPhoto && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="documentDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha del documento</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        disabled={uploadMutation.isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {hasExpiry && (
                <FormField
                  control={form.control}
                  name="expiresAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vencimiento</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          disabled={uploadMutation.isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!selectedFile || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? "Subiendo…" : "Subir"}
            </Button>
          </div>
        </form>
      </Form>
    </FormDialog>
  );
}
