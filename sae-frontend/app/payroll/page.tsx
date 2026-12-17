// filepath: sae-frontend/app/payroll/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Landmark,
  Plus,
  Save,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  SimpleCell,
  SimpleTable,
  useDataTable,
} from "@/components/data-table";
import {
  EmptyState,
  Field,
  PanelCard,
  QueryErrorState,
  SelectField,
  StatusBadge,
  formatDate,
  formatMoney,
} from "@/components/treasury/treasury-ui";
import {
  AddEmployeeDialog,
  CashOrdersDialog,
  MoneyCellInput,
  PayrollDateDialog,
  ReversePayrollDialog,
  formatMoneyInput,
  isValidMoney,
  normalizeMoney,
} from "@/components/payroll/payroll-dialogs";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { BalancesPanel } from "@/components/payroll/balances-panel";
import { ReceiptsImportDialog } from "@/components/payroll/receipts-import-dialog";
import { useMyCompanies } from "@/lib/hooks/useActiveCompany";
import { PayrollService } from "@/lib/api/employees/payroll.service";
import {
  usePayrollAction,
  usePayrollCompanies,
  usePayrollEmployees,
  usePayrollRun,
  usePayrollRuns,
} from "@/lib/hooks/usePayroll";
import {
  payrollPeriodLabel,
  payrollStatusLabels,
  type PayrollRun,
  type PayrollRunLine,
  type PayrollRunSummary,
} from "@/lib/types/domain/payroll";
import { cn } from "@/lib/utils";

type EditableField = "salary" | "netDeposit" | "judicialDeposit";
type LineEdits = Partial<Record<EditableField, string>>;

const COMPANY_STORAGE_KEY = "sae.payroll.companyId";

type PayrollView = "run" | "balances";

const statusTone = {
  DRAFT: "neutral",
  CONFIRMED: "success",
  REVERSED: "danger",
} as const;

/** Mes anterior al actual, en formato YYYY-MM */
function previousMonth() {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function toInput(value: string) {
  return Number(value) === 0 ? "" : formatMoneyInput(value);
}

function toAmount(value: string) {
  const normalized = normalizeMoney(value);
  return normalized === "" ? 0 : Number(normalized);
}

export default function PayrollPage() {
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const companies = usePayrollCompanies();
  const employees = usePayrollEmployees(isAdmin);
  const myCompanies = useMyCompanies(status === "authenticated");
  // Con una empresa activa, Sueldos trabaja sólo con ella; con "Todas" se elige.
  const activeCompanyId = myCompanies.data?.activeCompanyId ?? null;
  const [companyId, setCompanyId] = useState<number>();
  const [period, setPeriod] = useState(previousMonth);
  const [selectedRunId, setSelectedRunId] = useState<number>();
  const [view, setView] = useState<PayrollView>("run");

  // Empresas con su cantidad de empleados activos, las que tienen personal primero
  const companyOptions = useMemo(() => {
    const active = new Map<number, number>();
    for (const e of employees.data ?? []) {
      if (e.status === "ACTIVE" && e.companyId) {
        active.set(e.companyId, (active.get(e.companyId) ?? 0) + 1);
      }
    }
    return (companies.data ?? [])
      .filter((c) => activeCompanyId == null || c.id === activeCompanyId)
      .map((c) => ({ ...c, activeEmployees: active.get(c.id) ?? 0 }))
      .sort(
        (a, b) =>
          b.activeEmployees - a.activeEmployees ||
          (a.businessName || a.name).localeCompare(b.businessName || b.name, "es"),
      );
  }, [companies.data, employees.data, activeCompanyId]);

  // Empresa inicial: la activa, la última usada o la que tiene más empleados
  // activos. Si la elegida deja de estar entre las opciones (cambió la empresa
  // activa), se vuelve a elegir.
  useEffect(() => {
    if (!companyOptions.length || employees.isLoading || myCompanies.isLoading) return;
    if (companyId && companyOptions.some((c) => c.id === companyId)) return;
    const saved = Number(localStorage.getItem(COMPANY_STORAGE_KEY));
    const initial = companyOptions.find((c) => c.id === saved) ?? companyOptions[0];
    setCompanyId(initial.id);
    setSelectedRunId(undefined);
  }, [companyOptions, companyId, employees.isLoading, myCompanies.isLoading]);

  function selectCompany(id: number) {
    setCompanyId(id);
    setSelectedRunId(undefined);
    localStorage.setItem(COMPANY_STORAGE_KEY, String(id));
  }

  const runs = usePayrollRuns(companyId);
  const [year, month] = period.split("-").map(Number);
  const activeRun = runs.data?.find(
    (r) => r.periodYear === year && r.periodMonth === month && r.status !== "REVERSED",
  );
  const runId = selectedRunId ?? activeRun?.id;
  const run = usePayrollRun(runId);

  if (status === "loading") return <Skeleton className="h-96" />;
  if (!isAdmin) {
    return (
      <EmptyState>Sólo los administradores pueden ver y liquidar sueldos.</EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sueldos</h1>
          <p className="text-sm text-muted-foreground">
            Liquidación del mes: haberes, depósitos por banco y efectivo a pagar.
          </p>
          <div
            role="tablist"
            aria-label="Vista"
            className="mt-3 inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm"
          >
            {(
              [
                ["run", "Liquidación del mes"],
                ["balances", "Saldos"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => setView(key)}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition",
                  view === key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            id="payroll-company"
            label="Empresa"
            className="w-64"
            value={companyId ?? ""}
            onChange={(e) => selectCompany(Number(e.target.value))}
            disabled={companies.isLoading}
          >
            {companyOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.businessName || c.name}
                {c.activeEmployees ? ` (${c.activeEmployees})` : ""}
              </option>
            ))}
          </SelectField>
          {view === "run" && (
            <Field label="Período" htmlFor="payroll-period" className="w-44">
              <Input
                id="payroll-period"
                type="month"
                value={period}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setPeriod(e.target.value);
                  setSelectedRunId(undefined);
                }}
              />
            </Field>
          )}
        </div>
      </div>

      {companies.error && <QueryErrorState error={companies.error} />}

      {view === "balances" ? (
        companyId ? (
          <BalancesPanel
            companyId={companyId}
            companyName={(() => {
              const c = companyOptions.find((o) => o.id === companyId);
              return c ? c.businessName || c.name : "";
            })()}
          />
        ) : null
      ) : (
      <>
        {runs.error && <QueryErrorState error={runs.error} />}

        {runs.isLoading || (runId && run.isLoading) ? (
          <Skeleton className="h-80" />
        ) : run.error ? (
          <QueryErrorState error={run.error} />
        ) : run.data ? (
          <RunView
            key={`${run.data.id}-${run.data.status}-${run.data.depositsRegisteredAt ?? ""}`}
            run={run.data}
            onClose={selectedRunId ? () => setSelectedRunId(undefined) : undefined}
          />
        ) : companyId ? (
          <CreateRunCard companyId={companyId} year={year} month={month} />
        ) : null}

        <HistoryCard
          runs={runs.data ?? []}
          selectedId={runId}
          onSelect={(r) => {
            setPeriod(`${r.periodYear}-${String(r.periodMonth).padStart(2, "0")}`);
            setSelectedRunId(r.status === "REVERSED" ? r.id : undefined);
          }}
        />
      </>
      )}
    </div>
  );
}

// ── Sin liquidación para el período ──────────────────────────────────────

function CreateRunCard({
  companyId,
  year,
  month,
}: {
  companyId: number;
  year: number;
  month: number;
}) {
  const create = usePayrollAction(
    () => PayrollService.create({ companyId, periodYear: year, periodMonth: month }),
    "Borrador creado con los empleados activos",
  );
  return (
    <PanelCard title={`Liquidación ${payrollPeriodLabel(year, month)}`}>
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center">
        <p className="max-w-md text-sm text-muted-foreground">
          Todavía no hay liquidación para este mes. El borrador se arma con los empleados
          activos de la empresa y su sueldo acordado vigente; después cargás el neto del
          recibo de cada uno.
        </p>
        <Button onClick={() => create.mutate(undefined)} disabled={create.isPending}>
          <Plus className="mr-2 h-4 w-4" />
          {create.isPending ? "Creando…" : "Crear liquidación"}
        </Button>
      </div>
    </PanelCard>
  );
}

// ── Liquidación ──────────────────────────────────────────────────────────

function RunView({ run, onClose }: { run: PayrollRun; onClose?: () => void }) {
  const [edits, setEdits] = useState<Record<number, LineEdits>>({});
  const [dateMode, setDateMode] = useState<"confirm" | "deposits" | null>(null);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [lineToRemove, setLineToRemove] = useState<PayrollRunLine | null>(null);
  const [cashOpen, setCashOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);

  const isDraft = run.status === "DRAFT";
  const depositsDone = !!run.depositsRegisteredAt;
  const canEditDeposits = isDraft || (run.status === "CONFIRMED" && !depositsDone);

  const valueOf = (line: PayrollRunLine, field: EditableField) =>
    edits[line.id]?.[field] ?? toInput(line[field]);

  const changes = useMemo(() => {
    const result: Array<{ id: number } & LineEdits> = [];
    for (const line of run.lines) {
      const edit = edits[line.id];
      if (!edit) continue;
      const change: { id: number } & LineEdits = { id: line.id };
      let changed = false;
      for (const field of ["salary", "netDeposit", "judicialDeposit"] as const) {
        const value = edit[field];
        if (value === undefined) continue;
        const normalized = normalizeMoney(value) || "0";
        if (Number(normalized) !== Number(line[field])) {
          change[field] = normalized;
          changed = true;
        }
      }
      if (changed) result.push(change);
    }
    return result;
  }, [edits, run.lines]);

  const invalid = Object.values(edits).some((e) =>
    Object.values(e).some((v) => v !== undefined && v !== "" && !isValidMoney(v)),
  );
  const dirty = changes.length > 0;

  const save = usePayrollAction(
    () => PayrollService.updateLines(run.id, { lines: changes }),
    "Cambios guardados",
    () => setEdits({}),
  );
  const removeLine = usePayrollAction(
    (lineId: number) => PayrollService.removeLine(run.id, lineId),
    "Empleado quitado de la liquidación",
    () => setLineToRemove(null),
  );
  const removeRun = usePayrollAction(
    () => PayrollService.remove(run.id),
    "Borrador eliminado",
    () => setDeleteOpen(false),
  );

  // Totales en vivo, con los importes que se están editando
  const live = run.lines.map((line) => {
    const salary = toAmount(valueOf(line, "salary"));
    const net = toAmount(valueOf(line, "netDeposit"));
    const judicial = toAmount(valueOf(line, "judicialDeposit"));
    const previous = Number(line.previousBalance);
    return { line, salary, net, judicial, cash: previous + salary - net - judicial };
  });
  const totals = live.reduce(
    (acc, r) => ({
      previous: acc.previous + Number(r.line.previousBalance),
      salary: acc.salary + r.salary,
      net: acc.net + r.net,
      judicial: acc.judicial + r.judicial,
      cash: acc.cash + r.cash,
    }),
    { previous: 0, salary: 0, net: 0, judicial: 0, cash: 0 },
  );
  const alimonyCount = run.lines.filter((l) => l.hasAlimonyRetention).length;
  const missingAlimony = run.lines.filter(
    (l) => l.hasAlimonyRetention && toAmount(valueOf(l, "judicialDeposit")) === 0,
  ).length;
  const missingBank = run.lines.filter(
    (l) => l.missingBankAccount && toAmount(valueOf(l, "netDeposit")) > 0,
  ).length;

  function setField(line: PayrollRunLine, field: EditableField, value: string) {
    setEdits((prev) => ({ ...prev, [line.id]: { ...prev[line.id], [field]: value } }));
  }

  function guardDirty(action: () => void) {
    if (dirty) {
      toast.warning("Guardá los cambios antes de seguir");
      return;
    }
    action();
  }

  async function downloadAlimony() {
    try {
      await PayrollService.downloadAlimonyReport(
        run.id,
        `retenciones-alimentarias-${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}.xlsx`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo generar el reporte");
    }
  }

  async function download(format: "pdf" | "xlsx") {
    const name = `depositos-${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}.${format}`;
    try {
      await PayrollService.downloadDepositsReport(run.id, format, name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo generar el reporte");
    }
  }

  const isConfirmed = run.status === "CONFIRMED";
  const cashPaid = Number(run.totals.cashPaid);
  const cashPending = Number(run.totals.cashPending);
  const cashToOrder = run.lines.reduce((t, l) => t + Number(l.cashRemaining), 0);
  const cashDone =
    isConfirmed &&
    cashPending === 0 &&
    run.lines.every((l) => Number(l.suggestedCash) <= 0 || Number(l.cashPaid) > 0);

  const steps = [
    { label: "Borrador", done: true },
    { label: "Haberes acreditados", done: run.status !== "DRAFT" },
    { label: "Depósitos registrados", done: depositsDone },
    { label: "Efectivo pagado", done: cashDone },
  ];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Haberes" value={formatMoney(totals.salary)} />
        <Tile label="Depósito caja de ahorro" value={formatMoney(totals.net)} />
        <Tile
          label="Retención alimentaria"
          value={formatMoney(totals.judicial)}
          caption={
            alimonyCount
              ? `${alimonyCount} ${alimonyCount === 1 ? "empleado" : "empleados"} con retención`
              : "Nadie tiene retención marcada"
          }
        />
        <Tile
          label="Efectivo sugerido"
          value={formatMoney(totals.cash)}
          caption={
            isDraft
              ? "Saldo anterior + haberes − depósitos"
              : `Pagado ${formatMoney(cashPaid)}${cashPending > 0 ? ` · pendiente ${formatMoney(cashPending)}` : ""}`
          }
          highlight
        />
      </div>

      <PanelCard
        title={
          <span className="flex flex-wrap items-center gap-2">
            Liquidación {run.periodLabel}
            <StatusBadge tone={statusTone[run.status]}>
              {payrollStatusLabels[run.status]}
            </StatusBadge>
          </span>
        }
        description={<RunDescription run={run} />}
        actions={
          <>
            {onClose && (
              <Button variant="ghost" size="sm" onClick={onClose}>
                <X className="mr-1 h-4 w-4" />
                Cerrar
              </Button>
            )}
            {run.status !== "REVERSED" && (
              <>
                <Button variant="outline" size="sm" onClick={() => download("pdf")}>
                  <FileDown className="mr-2 h-4 w-4" />
                  Depósitos PDF
                </Button>
                <Button variant="outline" size="sm" onClick={() => download("xlsx")}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Excel
                </Button>
                {alimonyCount > 0 && (
                  <Button variant="outline" size="sm" onClick={downloadAlimony}>
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                    Retenciones
                  </Button>
                )}
              </>
            )}
            {canEditDeposits && (
              <Button size="sm" variant="outline" onClick={() => setReceiptsOpen(true)}>
                <FileUp className="mr-2 h-4 w-4" />
                Importar netos (PDF)
              </Button>
            )}
            {canEditDeposits && (
              <Button
                size="sm"
                variant={dirty ? "default" : "outline"}
                disabled={!dirty || invalid || save.isPending}
                onClick={() => save.mutate(undefined)}
              >
                <Save className="mr-2 h-4 w-4" />
                {save.isPending
                  ? "Guardando…"
                  : dirty
                    ? `Guardar cambios (${changes.length})`
                    : "Guardar cambios"}
              </Button>
            )}
            {isDraft && (
              <Button size="sm" onClick={() => guardDirty(() => setDateMode("confirm"))}>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Confirmar
              </Button>
            )}
            {isConfirmed && !depositsDone && (
              <Button size="sm" onClick={() => guardDirty(() => setDateMode("deposits"))}>
                <Landmark className="mr-2 h-4 w-4" />
                Registrar depósitos
              </Button>
            )}
            {isConfirmed && (
              <Button
                size="sm"
                variant={depositsDone && cashToOrder > 0 ? "default" : "outline"}
                onClick={() => guardDirty(() => setCashOpen(true))}
              >
                <Banknote className="mr-2 h-4 w-4" />
                Pagos en efectivo
              </Button>
            )}
          </>
        }
      >
        <ol className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          {steps.map((step, i) => (
            <li key={step.label} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1 ring-inset",
                  step.done && run.status !== "REVERSED"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-muted text-muted-foreground ring-border",
                )}
              >
                <span className="font-semibold">{i + 1}</span>
                {step.label}
              </span>
              {i < steps.length - 1 && <span className="text-muted-foreground">→</span>}
            </li>
          ))}
        </ol>

        {missingBank > 0 && canEditDeposits && (
          <p className="mb-4 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {missingBank === 1
              ? "Un empleado con depósito no tiene CBU ni alias cargado."
              : `${missingBank} empleados con depósito no tienen CBU ni alias cargado.`}{" "}
            Se carga en la pestaña Cuenta corriente del empleado.
          </p>
        )}

        {missingAlimony > 0 && canEditDeposits && (
          <p className="mb-4 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {missingAlimony === 1
              ? "Un empleado con retención alimentaria no tiene el importe del mes cargado."
              : `${missingAlimony} empleados con retención alimentaria no tienen el importe del mes cargado.`}
          </p>
        )}

        {run.lines.length === 0 ? (
          <EmptyState>La liquidación no tiene empleados.</EmptyState>
        ) : (
          <SimpleTable
            headers={[
              "Empleado",
              { label: "Saldo anterior", align: "right" },
              { label: "Haberes", align: "right" },
              { label: "Neto del recibo", align: "right" },
              { label: "Retención alimentaria", align: "right" },
              { label: "Efectivo sugerido", align: "right" },
              ...(isDraft ? [] : ["Efectivo por Tesorería"]),
              { label: "", srLabel: "Acciones" },
            ]}
            footer={
              <tr>
                <SimpleCell>Totales ({run.lines.length} empleados)</SimpleCell>
                <SimpleCell align="right" className="whitespace-nowrap">
                  {formatMoney(totals.previous)}
                </SimpleCell>
                <SimpleCell align="right" className="whitespace-nowrap">
                  {formatMoney(totals.salary)}
                </SimpleCell>
                <SimpleCell align="right" className="whitespace-nowrap">
                  {formatMoney(totals.net)}
                </SimpleCell>
                <SimpleCell align="right" className="whitespace-nowrap">
                  {formatMoney(totals.judicial)}
                </SimpleCell>
                <SimpleCell align="right" className="whitespace-nowrap">
                  {formatMoney(totals.cash)}
                </SimpleCell>
                {!isDraft && (
                  <SimpleCell className="whitespace-nowrap text-xs font-normal">
                    Pagado {formatMoney(cashPaid)}
                    {cashPending > 0 && (
                      <span className="block text-amber-700">
                        Pendiente {formatMoney(cashPending)}
                      </span>
                    )}
                  </SimpleCell>
                )}
                <SimpleCell>{null}</SimpleCell>
              </tr>
            }
          >
            {live.map(({ line, cash }) => (
              <tr key={line.id}>
                <SimpleCell className="min-w-56">
                  <Link
                    href={`/employees/${line.employeeId}/account`}
                    className="font-medium hover:underline"
                  >
                    {line.employeeName}
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {line.employeeCode && <span>Legajo {line.employeeCode}</span>}
                    {line.employeeStatus !== "ACTIVE" && (
                      <StatusBadge tone="warning">
                        {line.employeeStatus === "TERMINATED" ? "Baja" : "Suspendido"}
                      </StatusBadge>
                    )}
                    {line.hasAlimonyRetention && (
                      <span
                        className="text-sky-700"
                        title={line.alimonyReference ?? "Retención alimentaria"}
                      >
                        Retención alimentaria
                      </span>
                    )}
                    {line.missingBankAccount && (
                      <span className="text-amber-700">Sin CBU/alias</span>
                    )}
                  </div>
                </SimpleCell>
                <SimpleCell
                  className={cn(
                    "whitespace-nowrap text-right tabular-nums",
                    Number(line.previousBalance) < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(line.previousBalance)}
                </SimpleCell>
                <SimpleCell className="text-right">
                  {isDraft ? (
                    <MoneyCellInput
                      label={`Haberes de ${line.employeeName}`}
                      value={valueOf(line, "salary")}
                      onChange={(v) => setField(line, "salary", v)}
                    />
                  ) : (
                    <span className="whitespace-nowrap tabular-nums">
                      {formatMoney(line.salary)}
                    </span>
                  )}
                </SimpleCell>
                <SimpleCell className="text-right">
                  {canEditDeposits ? (
                    <MoneyCellInput
                      label={`Neto del recibo de ${line.employeeName}`}
                      value={valueOf(line, "netDeposit")}
                      onChange={(v) => setField(line, "netDeposit", v)}
                    />
                  ) : (
                    <span className="whitespace-nowrap tabular-nums">
                      {formatMoney(line.netDeposit)}
                    </span>
                  )}
                </SimpleCell>
                <SimpleCell className="text-right">
                  {!line.hasAlimonyRetention && Number(line.judicialDeposit) === 0 ? (
                    <span className="text-muted-foreground" title="Sin retención marcada en la ficha">
                      —
                    </span>
                  ) : canEditDeposits ? (
                    <MoneyCellInput
                      label={`Retención alimentaria de ${line.employeeName}`}
                      value={valueOf(line, "judicialDeposit")}
                      onChange={(v) => setField(line, "judicialDeposit", v)}
                    />
                  ) : (
                    <span className="whitespace-nowrap tabular-nums">
                      {Number(line.judicialDeposit) > 0 ? formatMoney(line.judicialDeposit) : "—"}
                    </span>
                  )}
                </SimpleCell>
                <SimpleCell
                  className={cn(
                    "whitespace-nowrap text-right font-medium tabular-nums",
                    cash < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(cash)}
                </SimpleCell>
                {!isDraft && (
                  <SimpleCell className="min-w-44">
                    <CashOrdersCell line={line} />
                  </SimpleCell>
                )}
                <SimpleCell className="w-10 text-right">
                  {isDraft && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar a ${line.employeeName}`}
                      title="Quitar de la liquidación"
                      onClick={() => setLineToRemove(line)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </SimpleCell>
              </tr>
            ))}
          </SimpleTable>
        )}

        {(isDraft || run.status === "CONFIRMED") && (
          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t pt-4">
            <div className="flex flex-wrap gap-2">
              {isDraft && (
                <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Agregar empleado
                </Button>
              )}
            </div>
            {isDraft ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Eliminar borrador
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setReverseOpen(true)}
              >
                <Ban className="mr-2 h-4 w-4" />
                Anular liquidación
              </Button>
            )}
          </div>
        )}
      </PanelCard>

      <PayrollDateDialog
        run={run}
        mode={dateMode}
        onOpenChange={(open) => !open && setDateMode(null)}
      />
      <ReversePayrollDialog run={run} open={reverseOpen} onOpenChange={setReverseOpen} />
      {isConfirmed && (
        <CashOrdersDialog run={run} open={cashOpen} onOpenChange={setCashOpen} />
      )}
      {receiptsOpen && (
        <ReceiptsImportDialog
          run={run}
          open={receiptsOpen}
          onOpenChange={setReceiptsOpen}
          onApply={(nets) =>
            setEdits((prev) => {
              const next = { ...prev };
              for (const [lineId, net] of Object.entries(nets)) {
                const id = Number(lineId);
                next[id] = { ...next[id], netDeposit: formatMoneyInput(net) };
              }
              return next;
            })
          }
        />
      )}
      <AddEmployeeDialog run={run} open={addOpen} onOpenChange={setAddOpen} />
      <DeleteConfirmationDialog
        open={lineToRemove != null}
        onOpenChange={(open) => !open && setLineToRemove(null)}
        confirmText="Quitar"
        onConfirm={() => {
          if (lineToRemove) removeLine.mutate(lineToRemove.id);
        }}
        title="Quitar empleado"
        description={`¿Quitar a ${lineToRemove?.employeeName ?? ""} de la liquidación ${run.periodLabel}?`}
        isLoading={removeLine.isPending}
      />
      <DeleteConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={() => {
          removeRun.mutate(undefined);
        }}
        title="Eliminar borrador"
        description={`Se elimina el borrador de la liquidación ${run.periodLabel}. No afecta las cuentas corrientes.`}
        isLoading={removeRun.isPending}
      />
    </>
  );
}

const orderTone = {
  PENDING: "warning",
  PAID: "success",
  REVERSED: "danger",
  CANCELLED: "neutral",
  DRAFT: "neutral",
} as const;

const orderLabel = {
  PENDING: "Pendiente",
  PAID: "Pagado",
  REVERSED: "Devuelto",
  CANCELLED: "Anulada",
  DRAFT: "Borrador",
} as const;

/** Órdenes de efectivo de la fila; se pagan o anulan en Tesorería. */
function CashOrdersCell({ line }: { line: PayrollRunLine }) {
  if (line.cashOrders.length === 0) {
    return Number(line.cashRemaining) > 0 ? (
      <span className="text-xs text-muted-foreground">Sin orden</span>
    ) : (
      <span className="text-xs text-muted-foreground">—</span>
    );
  }
  return (
    <ul className="space-y-1">
      {line.cashOrders.map((order) => (
        <li key={order.id} className="flex items-center gap-1.5 whitespace-nowrap text-xs">
          <StatusBadge tone={orderTone[order.status]}>{orderLabel[order.status]}</StatusBadge>
          <span className="tabular-nums">{formatMoney(order.amount)}</span>
          {order.status === "PAID" && order.paymentDate && (
            <span className="text-muted-foreground">{formatDate(order.paymentDate)}</span>
          )}
        </li>
      ))}
      {Number(line.cashRemaining) > 0 && line.cashOrders.some((o) => o.status === "PAID") && (
        <li
          className="text-xs text-muted-foreground"
          title="Diferencia con el sugerido: queda como saldo en la cuenta corriente y pasa al mes siguiente"
        >
          Resto en cuenta {formatMoney(line.cashRemaining)}
        </li>
      )}
    </ul>
  );
}

function RunDescription({ run }: { run: PayrollRun }) {
  const who = (u?: { name: string; username: string | null } | null) =>
    u ? u.name || u.username : "";
  const parts: string[] = [`${run.company.businessName || run.company.name}`];
  if (run.status === "DRAFT") {
    parts.push("Borrador: el saldo anterior es el saldo actual de cada cuenta");
  }
  if (run.salaryDate) {
    parts.push(`Haberes al ${formatDate(run.salaryDate)} (${who(run.confirmedBy)})`);
  }
  if (run.depositsDate) {
    parts.push(
      `Depósitos al ${formatDate(run.depositsDate)} (${who(run.depositsRegisteredBy)})`,
    );
  }
  if (run.status === "REVERSED") {
    parts.push(`Anulada por ${who(run.reversedBy)}: ${run.reverseReason ?? ""}`);
  }
  return <>{parts.join(" · ")}</>;
}

function Tile({
  label,
  value,
  caption,
  highlight,
}: {
  label: string;
  value: string;
  caption?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-4",
        highlight && "border-primary/40 bg-primary/5",
      )}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {caption && <p className="mt-1 text-xs text-muted-foreground">{caption}</p>}
    </div>
  );
}

// ── Historial ────────────────────────────────────────────────────────────

const historyColumns: ColumnDef<PayrollRunSummary>[] = [
  {
    id: "period",
    header: "Período",
    accessorFn: (r) => r.periodYear * 100 + r.periodMonth,
    cell: ({ row }) => (
      <span className="font-medium">
        {payrollPeriodLabel(row.original.periodYear, row.original.periodMonth)}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Estado",
    cell: ({ row }) => (
      <span className="flex flex-wrap gap-1.5">
        <StatusBadge tone={statusTone[row.original.status]}>
          {payrollStatusLabels[row.original.status]}
        </StatusBadge>
        {row.original.depositsRegisteredAt && row.original.status === "CONFIRMED" && (
          <StatusBadge tone="info">Depositada</StatusBadge>
        )}
      </span>
    ),
  },
  {
    accessorKey: "employeeCount",
    header: "Empleados",
    meta: { align: "right" },
  },
  {
    id: "salary",
    header: "Haberes",
    accessorFn: (r) => Number(r.totals.salary),
    cell: ({ row }) => formatMoney(row.original.totals.salary),
    meta: { align: "right" },
  },
  {
    id: "deposits",
    header: "Depósitos",
    accessorFn: (r) => Number(r.totals.netDeposit) + Number(r.totals.judicialDeposit),
    cell: ({ getValue }) => formatMoney(getValue<number>()),
    meta: { align: "right" },
  },
  {
    id: "suggestedCash",
    header: "Efectivo sugerido",
    accessorFn: (r) => Number(r.totals.suggestedCash),
    cell: ({ row }) => formatMoney(row.original.totals.suggestedCash),
    meta: { align: "right" },
  },
];

function HistoryCard({
  runs,
  selectedId,
  onSelect,
}: {
  runs: PayrollRunSummary[];
  selectedId?: number;
  onSelect: (run: PayrollRunSummary) => void;
}) {
  const { table } = useDataTable({
    data: runs,
    columns: historyColumns,
    storageKey: "payroll-runs",
    initialState: { initialSorting: [{ id: "period", desc: true }] },
  });
  return (
    <PanelCard
      title="Liquidaciones anteriores"
      description="Elegí una para verla. Las anuladas quedan como registro."
    >
      <DataTable
        table={table}
        onRowClick={onSelect}
        rowClassName={(row) =>
          row.original.id === selectedId ? "bg-primary/5" : undefined
        }
        emptyMessage="Todavía no hay liquidaciones para esta empresa."
      />
    </PanelCard>
  );
}
