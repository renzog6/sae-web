import { createApiHooks } from "@/lib/hooks/createApiHooks";
import { ServerFilesService } from "@/lib/api/server-files/server-files.service";
import type { UploadServerFileData } from "@/lib/types/domain/server-file";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/**
 * Las compras y ventas muestran las facturas del equipo: subir o borrar un
 * archivo también refresca las transacciones.
 */
const invalidateFileQueries = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ["server-files", "list"] });
  qc.invalidateQueries({ queryKey: ["equipment-transactions"] });
};

const base = createApiHooks(ServerFilesService, "server-files", {
  onDeleteSuccess: invalidateFileQueries,
});

const useUpload = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UploadServerFileData) => ServerFilesService.upload(data),
    onSuccess: () => invalidateFileQueries(qc),
  });
};

const useDownload = () =>
  useMutation({
    mutationFn: ({ documentId, filename }: { documentId: number; filename: string }) =>
      ServerFilesService.downloadById(documentId, filename),
  });

const usePreview = () =>
  useMutation({
    mutationFn: (id: number) => ServerFilesService.preview(id),
  });

const useAuditLog = (enabled = false) =>
  useQuery({
    queryKey: ["server-files", "audit"],
    queryFn: () => ServerFilesService.getAuditLog(),
    enabled,
  });

/**
 * URL local (`blob:`) del contenido de un archivo, para `<img>` o `<iframe>`.
 * La API pide el header Authorization, así que no se puede usar la URL directa.
 * El blob queda en caché; la URL se libera al desmontar.
 */
export function useServerFileObjectUrl(id: number | null) {
  const { data: blob, isLoading, error } = useQuery({
    queryKey: ["server-files", "content", id],
    queryFn: () => ServerFilesService.getContentBlob(id as number),
    enabled: id != null,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [blob]);

  return { url: blob ? url : null, isLoading, error };
}

const serverFilesHooks = { ...base, useUpload, useDownload, usePreview, useAuditLog };

export const useServerFiles = () => serverFilesHooks;
