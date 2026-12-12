"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ServerFilesService } from "@/lib/api/server-files/server-files.service";
import type { TransactionInvoice } from "@/lib/types/domain/equipment-transaction";
import { cn } from "@/lib/utils";

interface TransactionInvoicesProps {
  invoices?: TransactionInvoice[];
  /** Texto cuando no hay factura; sin él no se muestra nada. */
  emptyText?: string;
  className?: string;
}

/**
 * Botones para descargar las facturas de una compra o venta, tomadas de los
 * documentos del equipo (categorías «Factura de compra» y «Factura de venta»).
 */
export function TransactionInvoices({
  invoices,
  emptyText,
  className,
}: TransactionInvoicesProps) {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  if (!invoices?.length) {
    return emptyText ? (
      <span className="text-sm text-muted-foreground">{emptyText}</span>
    ) : null;
  }

  const download = async (invoice: TransactionInvoice) => {
    setDownloadingId(invoice.id);
    try {
      await ServerFilesService.downloadById(invoice.id, invoice.filename);
    } catch {
      toast.error("No se pudo descargar la factura");
    } finally {
      setDownloadingId(null);
    }
  };

  const single = invoices.length === 1;
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {invoices.map((invoice) => {
        const busy = downloadingId === invoice.id;
        return (
          <Button
            key={invoice.id}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 max-w-48 gap-1.5 px-2 text-xs"
            disabled={busy}
            onClick={() => download(invoice)}
            title={`Descargar ${invoice.filename}`}
            aria-label={`Descargar factura ${invoice.filename}`}
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <FileDown className="size-3.5" aria-hidden />
            )}
            <span className="truncate">{single ? "Factura" : invoice.filename}</span>
          </Button>
        );
      })}
    </div>
  );
}
