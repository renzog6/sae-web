// filepath: sae-frontend/components/payroll/receipts-import-dialog.tsx
"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormDialogShell } from "@/components/treasury/cash-box-dialogs";
import {
  Field,
  StatusBadge,
  formatMoney,
} from "@/components/treasury/treasury-ui";
import { SimpleCell, SimpleTable } from "@/components/data-table";
import { PayrollService } from "@/lib/api/employees/payroll.service";
import type {
  PayrollReceiptRow,
  PayrollReceiptsPreview,
  PayrollRun,
} from "@/lib/types/domain/payroll";
import { cn } from "@/lib/utils";

/**
 * Lee el «Resumen de Sueldos» en PDF del estudio contable y pasa el neto de
 * cada empleado a la columna «Neto del recibo». No guarda: los importes quedan
 * como cambios sin guardar en la liquidación, para revisarlos.
 */
export function ReceiptsImportDialog({
  run,
  open,
  onOpenChange,
  onApply,
}: {
  run: PayrollRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Netos a cargar por fila de la liquidación (texto decimal) */
  onApply: (nets: Record<number, string>) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PayrollReceiptsPreview | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const read = useMutation({
    mutationFn: () => PayrollService.previewReceipts(run.id, file!),
    onSuccess: (data) => {
      setPreview(data);
      setSelected(
        Object.fromEntries(data.rows.map((r) => [rowKey(r), r.lineId != null])),
      );
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "No se pudo leer el PDF"),
  });

  const lineNames = useMemo(
    () => new Map(run.lines.map((l) => [l.id, l.employeeName])),
    [run.lines],
  );
  const applicable = (preview?.rows ?? []).filter(
    (r) => r.lineId != null && selected[rowKey(r)],
  );
  const applicableTotal = applicable.reduce((t, r) => t + Number(r.net), 0);

  function apply() {
    onApply(Object.fromEntries(applicable.map((r) => [r.lineId!, r.net])));
    toast.success(
      `${applicable.length} neto(s) cargados. Revisalos y guardá los cambios de la liquidación.`,
    );
    onOpenChange(false);
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Importar netos del recibo"
      description="Subí el «Resumen de Sueldos» en PDF del estudio contable. Cada empleado se busca por CUIL (o por nombre si el CUIL no coincide) y su neto pasa a la columna «Neto del recibo». Nada se guarda hasta que guardes los cambios de la liquidación."
      className="sm:max-w-5xl"
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) read.mutate();
        }}
      >
        <Field label="Resumen de sueldos (.pdf)" htmlFor="receipts-file" className="w-80">
          <Input
            id="receipts-file"
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" disabled={!file || read.isPending}>
          {read.isPending ? "Leyendo…" : "Leer PDF"}
        </Button>
      </form>

      {preview && (
        <div className="space-y-3">
          {preview.warnings.length > 0 && (
            <div
              role="alert"
              className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              {preview.warnings.map((w) => (
                <p key={w} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {w}
                </p>
              ))}
            </div>
          )}

          <p className="text-sm text-muted-foreground">
            {preview.periodMonth && preview.periodYear
              ? `Período ${String(preview.periodMonth).padStart(2, "0")}/${preview.periodYear}`
              : "Período no indicado"}
            {preview.companyCuit ? ` · CUIT ${preview.companyCuit}` : ""} ·{" "}
            {preview.rows.length} empleado(s) · neto {formatMoney(preview.totalNet)}
          </p>

          <SimpleTable
            maxHeight="50vh"
            minWidth={560}
            headers={[
              { label: "", srLabel: "Cargar" },
              "En el PDF",
              { label: "Neto", align: "right" },
              "Empleado",
              { label: "Neto actual", align: "right" },
            ]}
          >
            {preview.rows.map((r) => {
              const key = rowKey(r);
              const cuilDiffers =
                r.matchedBy === "NAME" &&
                r.employeeCuil != null &&
                r.employeeCuil.replace(/\D/g, "") !== r.cuil.replace(/\D/g, "");
              return (
                <tr key={key} className={cn(r.lineId == null && "opacity-70")}>
                  <SimpleCell>
                    <Checkbox
                      aria-label={`Cargar el neto de ${r.name}`}
                      disabled={r.lineId == null}
                      checked={!!selected[key] && r.lineId != null}
                      onCheckedChange={(v) =>
                        setSelected((prev) => ({ ...prev, [key]: v === true }))
                      }
                    />
                  </SimpleCell>
                  <SimpleCell>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      Legajo {r.fileNumber} · CUIL {r.cuil}
                    </div>
                    {r.netMismatch && (
                      <div className="text-xs text-amber-700">
                        El neto no cierra con haberes − retenciones
                      </div>
                    )}
                  </SimpleCell>
                  <SimpleCell className="whitespace-nowrap text-right font-medium tabular-nums">
                    {formatMoney(r.net)}
                  </SimpleCell>
                  <SimpleCell>
                    {r.employeeId == null ? (
                      <StatusBadge tone="danger">Sin coincidencia</StatusBadge>
                    ) : (
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{r.employeeName}</span>
                          <StatusBadge tone={r.matchedBy === "CUIL" ? "success" : "warning"}>
                            {r.matchedBy === "CUIL" ? "por CUIL" : "por nombre"}
                          </StatusBadge>
                        </div>
                        {cuilDiffers && (
                          <div className="text-xs text-amber-700">
                            CUIL en la ficha: {r.employeeCuil}. Revisá cuál es el correcto.
                          </div>
                        )}
                        {r.lineId == null && (
                          <div className="text-xs text-amber-700">
                            No está en la liquidación; agregalo para cargar su neto.
                          </div>
                        )}
                      </div>
                    )}
                  </SimpleCell>
                  <SimpleCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                    {r.currentNet == null
                      ? "—"
                      : Number(r.currentNet) === 0
                        ? "sin cargar"
                        : formatMoney(r.currentNet)}
                  </SimpleCell>
                </tr>
              );
            })}
          </SimpleTable>

          {preview.linesWithoutReceipt.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {preview.linesWithoutReceipt.length > 8
                ? `${preview.linesWithoutReceipt.length} empleados de la liquidación no están en el PDF`
                : `Sin recibo en el PDF: ${preview.linesWithoutReceipt
                    .map((id) => lineNames.get(id) ?? `fila ${id}`)
                    .join(", ")}`}
              . Su neto no cambia.
            </p>
          )}
        </div>
      )}

      <DialogFooter className="items-center gap-3 sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {preview
            ? `${applicable.length} neto(s) a cargar · ${formatMoney(applicableTotal)}`
            : "Elegí el PDF del estudio contable."}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={apply} disabled={applicable.length === 0}>
            Cargar netos
          </Button>
        </div>
      </DialogFooter>
    </FormDialogShell>
  );
}

function rowKey(r: PayrollReceiptRow) {
  return `${r.fileNumber}-${r.cuil}`;
}
