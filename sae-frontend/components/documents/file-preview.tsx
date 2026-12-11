// filepath: sae-frontend/components/documents/file-preview.tsx
"use client";

import { Download, File, FileText, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useServerFileObjectUrl } from "@/lib/hooks/useServerFiles";
import type { ServerFile } from "@/lib/types/domain/server-file";
import { cn } from "@/lib/utils";
import { isImageFile } from "@/lib/utils/server-file";

export function getFileIcon(mimetype: string) {
  if (mimetype.startsWith("image/")) return ImageIcon;
  if (mimetype.includes("pdf")) return FileText;
  return File;
}

/** Miniatura de una imagen; los demás tipos muestran su ícono. */
export function FileThumbnail({
  file,
  className,
}: {
  file: ServerFile;
  className?: string;
}) {
  const image = isImageFile(file);
  const { url, error } = useServerFileObjectUrl(image ? file.id : null);
  const Icon = getFileIcon(file.mimetype);

  if (image && url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- blob: local, sin optimizar
      <img
        src={url}
        alt={file.description || file.filename}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }
  if (image && !error) return <Skeleton className={cn("h-full w-full", className)} />;
  return (
    <div
      className={cn(
        "flex h-full w-full items-center justify-center bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="h-6 w-6" />
    </div>
  );
}

/** Visor de imágenes y PDF dentro de la aplicación. */
export function FilePreviewDialog({
  file,
  onOpenChange,
  onDownload,
}: {
  file: ServerFile | null;
  onOpenChange: (open: boolean) => void;
  onDownload: (file: ServerFile) => void;
}) {
  const { url, isLoading, error } = useServerFileObjectUrl(file?.id ?? null);

  return (
    <Dialog open={file != null} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">
            {file?.description || file?.filename}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">{file?.filename}</span>
            {file && (
              <Button size="sm" variant="outline" onClick={() => onDownload(file)}>
                <Download className="mr-1.5 h-4 w-4" />
                Descargar
              </Button>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-[50vh] flex-1 items-center justify-center overflow-auto rounded-md bg-muted/40">
          {error ? (
            <p className="text-sm text-destructive">
              No se pudo cargar el archivo.
            </p>
          ) : isLoading || !url || !file ? (
            <Skeleton className="h-[50vh] w-full" />
          ) : isImageFile(file) ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob: local, sin optimizar
            <img
              src={url}
              alt={file.description || file.filename}
              className="max-h-[70vh] max-w-full object-contain"
            />
          ) : (
            <iframe
              src={url}
              title={file.filename}
              className="h-[70vh] w-full rounded-md border-0"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
