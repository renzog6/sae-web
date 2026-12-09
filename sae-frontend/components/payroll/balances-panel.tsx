// filepath: sae-frontend/components/payroll/balances-panel.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormDialogShell } from "@/components/treasury/cash-box-dialogs";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  DataTableToolbar,
  SimpleCell,
  SimpleTable,
  inSelectionFilter,
  useDataTable,
} from "@/components/data-table";
import {
  Field,
  PanelCard,
  StatusBadge,
  formatDate,
  formatMoney,
} from "@/components/treasury/treasury-ui";
import { todayAr } from "@/components/employees/employee-account-dialogs";
import { EmployeeBalancesService } from "@/lib/api/employees/employee-account.service";
import { useEmployeeBalances } from "@/lib/hooks/useEmployeeAccount";
import {
  formatSignedMoneyInput,
  isValidSignedMoney,
  normalizeSignedMoney,
} from "@/lib/money-input";
import type {
  EmployeeBalanceRow,
  EmployeeStatus,
  OpeningBalancesPreview,
} from "@/lib/types/domain/employee-account";
import { cn } from "@/lib/utils";

const employeeStatusLabels: Record<EmployeeStatus, string> = {
  ACTIVE: "Activo",
  SUSPENDED: "Suspendido",
  TERMINATED: "Baja",
};

const employeeStatusTones = {
  ACTIVE: "success",
  SUSPENDED: "warning",
  TERMINATED: "neutral",
} as const;

const EMPTY_ROWS: EmployeeBalanceRow[] = [];

const balanceColumns: ColumnDef<EmployeeBalanceRow>[] = [
  {
    accessorKey: "employeeCode",
    header: "Legajo",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.employeeCode ?? "—"}
      </span>
    ),
  },
  {
    accessorKey: "name",
    header: "Empleado",
    cell: ({ row }) => {
      const r = row.original;
      return (
        <>
          <Link
            href={`/employees/${r.employeeId}/account`}
            className="font-medium hover:underline"
          >
            {r.name}
          </Link>
          {!r.hasOpeningBalance && r.status === "ACTIVE" && (
            <span className="ml-2 text-xs text-muted-foreground">sin saldo inicial</span>
          )}
        </>
      );
    },
  },
  {
    accessorKey: "cuil",
    header: "CUIL",
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">{row.original.cuil ?? "—"}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Estado",
    filterFn: inSelectionFilter,
    cell: ({ row }) => (
      <StatusBadge tone={employeeStatusTones[row.original.status]}>
        {employeeStatusLabels[row.original.status]}
      </StatusBadge>
    ),
    meta: {
      filter: {
        variant: "select",
        options: Object.entries(employeeStatusLabels).map(([value, label]) => ({
          value,
          label,
        })),
      },
    },
  },
  {
    accessorKey: "lastEntryDate",
    header: "Último mov.",
    cell: ({ row }) => formatDate(row.original.lastEntryDate),
  },
  {
    id: "balance",
    header: "Saldo",
    accessorFn: (r) => Number(r.balance),
    cell: ({ row }) => (
      <span className={cn("font-medium", balanceClass(row.original.balance))}>
        {formatMoney(row.original.balance)}
      </span>
    ),
    meta: { align: "right" },
  },
];

function balanceClass(value: string) {
  const n = Number(value);
  return n < 0 ? "text-red-600" : n > 0 ? "text-emerald-700" : "text-muted-foreground";
}

/** Último día del mes anterior, YYYY-MM-DD */
function endOfPreviousMonth() {
  const [y, m] = todayAr().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 0));
  return d.toISOString().slice(0, 10);
}

function ddmmyyyy(value: string) {
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

// ── Saldos ───────────────────────────────────────────────────────────────

export function BalancesPanel({
  companyId,
  companyName,
}: {
  companyId: number;
  companyName: string;
}) {
  const [date, setDate] = useState(todayAr);
  const [includeTerminated, setIncludeTerminated] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const query = useMemo(
    () => ({ companyId, date, includeTerminated }),
    [companyId, date, includeTerminated],
  );
  const balances = useEmployeeBalances(query);

  const { table } = useDataTable({
    data: balances.data?.rows ?? EMPTY_ROWS,
    columns: balanceColumns,
    storageKey: "employee-balances",
    getRowId: (row) => String(row.employeeId),
    // La lista completa entra en una página, como antes de la migración.
    initialState: { initialSorting: [{ id: "name", desc: false }], initialPageSize: 100 },
  });
  const missingOpening = (balances.data?.rows ?? []).filter(
    (r) => r.status === "ACTIVE" && !r.hasOpeningBalance,
  ).length;

  async function exportExcel() {
    setExporting(true);
    try {
      await EmployeeBalancesService.exportBalances(query, `saldos-empleados-${date}.xlsx`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo exportar");
    } finally {
      setExporting(false);
    }
  }

  const totals = balances.data?.totals;

  return (
    <div className="space-y-4">
      <PanelCard
        title={`Saldos de cuentas corrientes · ${companyName}`}
        description="Saldo positivo: la empresa le debe al empleado. Negativo: el empleado le debe a la empresa."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="mr-2 h-4 w-4" />
              Saldos iniciales
            </Button>
            <Button
              variant="outline"
              onClick={exportExcel}
              disabled={exporting || !balances.data}
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" />
              {exporting ? "Exportando…" : "Excel"}
            </Button>
          </>
        }
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Saldo al" htmlFor="balances-date" className="w-44">
            <Input
              id="balances-date"
              type="date"
              value={date}
              max={todayAr()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </Field>
          <label className="flex h-9 items-center gap-2 text-sm">
            <Checkbox
              checked={includeTerminated}
              onCheckedChange={(v) => setIncludeTerminated(v === true)}
            />
            Incluir dados de baja
          </label>
        </div>

        {totals && (
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <Total label="A favor de los empleados" value={totals.inFavorOfEmployees} />
            <Total label="A favor de la empresa" value={totals.inFavorOfCompany} />
            <Total label="Saldo neto" value={totals.net} strong />
          </div>
        )}

        {missingOpening > 0 && (
          <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {missingOpening === 1
              ? "Un empleado activo no tiene saldo inicial."
              : `${missingOpening} empleados activos no tienen saldo inicial.`}{" "}
            Cargalo con «Saldos iniciales».
          </p>
        )}

        <DataTable
          table={table}
          isLoading={balances.isPending}
          isFetching={balances.isFetching}
          error={balances.error}
          onRetry={() => balances.refetch()}
          emptyMessage="No hay empleados para mostrar."
          toolbar={
            <DataTableToolbar table={table} searchPlaceholder="Nombre, legajo o CUIL" />
          }
        />
      </PanelCard>

      {importOpen && (
        <OpeningBalancesDialog
          companyId={companyId}
          open={importOpen}
          onOpenChange={setImportOpen}
        />
      )}
    </div>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-lg tabular-nums",
          strong ? "font-semibold" : "font-medium",
          balanceClass(value),
        )}
      >
        {formatMoney(value)}
      </p>
    </div>
  );
}

// ── Saldos iniciales desde la planilla ───────────────────────────────────

interface RowState {
  include: boolean;
  employeeId: number | null;
  amount: string;
}

function OpeningBalancesDialog({
  companyId,
  open,
  onOpenChange,
}: {
  companyId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [cutoff, setCutoff] = useState(endOfPreviousMonth);
  const [preview, setPreview] = useState<OpeningBalancesPreview | null>(null);
  const [rows, setRows] = useState<RowState[]>([]);
  const [detail, setDetail] = useState("");

  const read = useMutation({
    mutationFn: () =>
      EmployeeBalancesService.previewOpeningBalances(file!, companyId, cutoff),
    onSuccess: (data) => {
      setPreview(data);
      setDetail(`Planilla al ${ddmmyyyy(data.cutoffDate)}`);
      const blocked = new Set(
        data.employees.filter((e) => e.hasOpeningBalance).map((e) => e.id),
      );
      setRows(
        data.sheets.map((s) => ({
          include: s.employeeId != null && !blocked.has(s.employeeId) && !s.duplicateMatch,
          employeeId: s.employeeId,
          amount: formatSignedMoneyInput(s.balance),
        })),
      );
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "No se pudo leer la planilla"),
  });

  const save = useMutation({
    mutationFn: () =>
      EmployeeBalancesService.createOpeningBalances({
        companyId,
        date: preview!.cutoffDate,
        detail: detail.trim() || undefined,
        items: rows
          .filter((r) => r.include && r.employeeId != null)
          .map((r) => ({ employeeId: r.employeeId!, amount: normalizeSignedMoney(r.amount) })),
      }),
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["employee-account"] }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      toast.success(
        data.created === 1
          ? "Se cargó un saldo inicial"
          : `Se cargaron ${data.created} saldos iniciales`,
      );
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "No se pudo guardar"),
  });

  const employeesById = useMemo(
    () => new Map((preview?.employees ?? []).map((e) => [e.id, e])),
    [preview],
  );
  const selectedCount = new Map<number, number>();
  for (const r of rows) {
    if (r.include && r.employeeId != null) {
      selectedCount.set(r.employeeId, (selectedCount.get(r.employeeId) ?? 0) + 1);
    }
  }
  const included = rows.filter((r) => r.include);
  const problems = included.filter(
    (r) =>
      r.employeeId == null ||
      (selectedCount.get(r.employeeId) ?? 0) > 1 ||
      employeesById.get(r.employeeId)?.hasOpeningBalance ||
      !isValidSignedMoney(r.amount) ||
      Number(normalizeSignedMoney(r.amount)) === 0,
  ).length;
  const total = included.reduce(
    (sum, r) => sum + (isValidSignedMoney(r.amount) ? Number(normalizeSignedMoney(r.amount)) : 0),
    0,
  );

  function update(index: number, patch: Partial<RowState>) {
    setRows((current) => current.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Saldos iniciales desde la planilla"
      description="Se toma una hoja por empleado (Fecha, Debe, Haber) y se suman los movimientos hasta la fecha de corte. Revisá cada fila antes de cargar: el saldo inicial queda como primer movimiento de la cuenta corriente."
      className="sm:max-w-6xl"
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) read.mutate();
        }}
      >
        <Field label="Planilla (.xlsx)" htmlFor="opening-file" className="w-80">
          <Input
            id="opening-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
            }}
          />
        </Field>
        <Field label="Fecha de corte" htmlFor="opening-cutoff" className="w-44">
          <Input
            id="opening-cutoff"
            type="date"
            value={cutoff}
            max={todayAr()}
            onChange={(e) => {
              if (!e.target.value) return;
              setCutoff(e.target.value);
              setPreview(null);
            }}
          />
        </Field>
        <Button type="submit" variant="secondary" disabled={!file || read.isPending}>
          {read.isPending ? "Leyendo…" : "Leer planilla"}
        </Button>
      </form>

      {preview && (
        <div className="space-y-3">
          <SimpleTable
            headers={[
              { label: "", srLabel: "Cargar" },
              "Hoja",
              "Movimientos",
              "Empleado",
              { label: "Saldo al corte", align: "right" },
              "Avisos",
            ]}
          >
            {preview.sheets.map((s, i) => {
              const row = rows[i];
              const employee = row.employeeId != null ? employeesById.get(row.employeeId) : undefined;
              const warnings: string[] = [];
              if (row.employeeId == null) {
                warnings.push(
                  s.candidateIds.length > 1
                    ? "Varios empleados posibles: elegí uno"
                    : "No se encontró el empleado: elegilo",
                );
              }
              if (employee?.hasOpeningBalance) warnings.push("Ya tiene saldo inicial");
              if (row.employeeId != null && (selectedCount.get(row.employeeId) ?? 0) > 1) {
                warnings.push("Empleado elegido en otra hoja");
              }
              if (s.employeeId === row.employeeId && s.existingEntries > 0) {
                warnings.push(
                  `Ya tiene ${s.existingEntries} movimiento(s) desde el ${formatDate(s.firstEntryDate)}`,
                );
              }
              if (employee && employee.status !== "ACTIVE") {
                warnings.push(`Empleado ${employeeStatusLabels[employee.status].toLowerCase()}`);
              }
              if (s.rowsWithoutDate > 0) {
                warnings.push(`${s.rowsWithoutDate} fila(s) sin fecha no sumadas`);
              }
              if (s.rowsAfterCutoff > 0) {
                warnings.push(`${s.rowsAfterCutoff} fila(s) posteriores al corte`);
              }
              if (s.sheetBalance != null && s.sheetBalance !== s.balance) {
                warnings.push(
                  `La planilla muestra ${formatMoney(s.sheetBalance)} (redondeo de centavos)`,
                );
              }
              const invalid = row.amount !== "" && !isValidSignedMoney(row.amount);
              return (
                <tr key={s.sheetName} className={cn(!row.include && "opacity-60")}>
                  <SimpleCell>
                    <Checkbox
                      aria-label={`Cargar ${s.title}`}
                      checked={row.include}
                      onCheckedChange={(v) => update(i, { include: v === true })}
                    />
                  </SimpleCell>
                  <SimpleCell>
                    <div className="font-medium">{s.title}</div>
                    <div className="text-xs text-muted-foreground">
                      Hoja «{s.sheetName}»
                      {s.hireDate ? ` · alta ${formatDate(s.hireDate)}` : ""}
                    </div>
                  </SimpleCell>
                  <SimpleCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {s.rowsCounted} · {formatDate(s.firstDate)} al {formatDate(s.lastDate)}
                  </SimpleCell>
                  <SimpleCell>
                    <select
                      aria-label={`Empleado de la hoja ${s.sheetName}`}
                      className="h-8 w-56 rounded-md border border-input bg-background px-2 text-sm"
                      value={row.employeeId ?? ""}
                      onChange={(e) =>
                        update(i, {
                          employeeId: e.target.value ? Number(e.target.value) : null,
                          include: !!e.target.value,
                        })
                      }
                    >
                      <option value="">— Elegir —</option>
                      {preview.employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                          {e.status !== "ACTIVE" ? " (baja)" : ""}
                          {e.hasOpeningBalance ? " · con saldo" : ""}
                        </option>
                      ))}
                    </select>
                  </SimpleCell>
                  <SimpleCell>
                    <Input
                      aria-label={`Saldo de ${s.title}`}
                      aria-invalid={invalid}
                      inputMode="decimal"
                      value={row.amount}
                      onChange={(e) => update(i, { amount: e.target.value })}
                      onBlur={(e) =>
                        isValidSignedMoney(e.target.value) &&
                        update(i, { amount: formatSignedMoneyInput(e.target.value) })
                      }
                      className={cn(
                        "h-8 w-40 text-right tabular-nums",
                        Number(normalizeSignedMoney(row.amount)) < 0 && "text-red-600",
                        invalid && "border-destructive",
                      )}
                    />
                  </SimpleCell>
                  <SimpleCell className="text-xs">
                    {warnings.length ? (
                      <ul className="space-y-0.5 text-amber-700">
                        {warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </SimpleCell>
                </tr>
              );
            })}
          </SimpleTable>

          {preview.skipped.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Hojas no leídas:{" "}
              {preview.skipped.map((s) => `«${s.sheetName}»: ${s.reason}`).join("; ")}.
            </p>
          )}

          <Field label="Detalle del movimiento" htmlFor="opening-detail" className="max-w-sm">
            <Input
              id="opening-detail"
              value={detail}
              maxLength={191}
              onChange={(e) => setDetail(e.target.value)}
            />
          </Field>
        </div>
      )}

      <DialogFooter className="items-center gap-3 sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {preview
            ? `${included.length} saldo(s) al ${ddmmyyyy(preview.cutoffDate)} · neto ${formatMoney(total)}`
            : "Elegí la planilla y la fecha de corte."}
          {problems > 0 && (
            <span className="ml-2 text-destructive">
              {problems === 1 ? "Hay una fila a revisar." : `Hay ${problems} filas a revisar.`}
            </span>
          )}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={!preview || included.length === 0 || problems > 0 || save.isPending}
          >
            {save.isPending ? "Cargando…" : "Cargar saldos iniciales"}
          </Button>
        </div>
      </DialogFooter>
    </FormDialogShell>
  );
}
