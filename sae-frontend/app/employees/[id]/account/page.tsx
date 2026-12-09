// filepath: sae-frontend/app/employees/[id]/account/page.tsx
"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Banknote, FileDown, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SimpleCell, SimpleTable } from "@/components/data-table";
import {
  EmptyState,
  Field,
  PanelCard,
  QueryErrorState,
  StatusBadge,
  formatDate,
  formatMoney,
} from "@/components/treasury/treasury-ui";
import {
  AccountEntryDialog,
  CashAdvanceDialog,
  PaymentInfoDialog,
  ReverseEntryDialog,
  SalaryDialog,
} from "@/components/employees/employee-account-dialogs";
import { EmployeeAccountService } from "@/lib/api/employees/employee-account.service";
import {
  useEmployeeAccount,
  useEmployeeAccountAction,
  useEmployeeSalaries,
} from "@/lib/hooks/useEmployeeAccount";
import {
  accountCategoryLabels,
  paymentMethodLabels,
  type EmployeeAccountEntry,
  type EmployeeSalary,
} from "@/lib/types/domain/employee-account";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { cn } from "@/lib/utils";

function balanceCaption(value: string) {
  const n = Number(value);
  if (n > 0) return "La empresa le debe al empleado";
  if (n < 0) return "El empleado le debe a la empresa";
  return "Cuenta saldada";
}

function period(entry: EmployeeAccountEntry) {
  return entry.periodYear != null && entry.periodMonth != null
    ? `${entry.periodYear}-${String(entry.periodMonth).padStart(2, "0")}`
    : null;
}

function Amount({ value }: { value: string }) {
  return Number(value) > 0 ? <>{formatMoney(value)}</> : null;
}

function SummaryTile({
  label,
  value,
  caption,
  tone,
  action,
  compact,
}: {
  label: string;
  value: string;
  caption?: string;
  tone?: "positive" | "negative";
  action?: React.ReactNode;
  /** Texto largo (CBU): letra más chica y corte de línea */
  compact?: boolean;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {action}
      </div>
      <p
        className={cn(
          "mt-1 font-semibold tabular-nums",
          compact ? "break-all font-mono text-base" : "text-2xl",
          tone === "negative" && "text-red-600",
        )}
      >
        {value}
      </p>
      {caption && <p className="mt-1 text-xs text-muted-foreground">{caption}</p>}
    </div>
  );
}

export default function EmployeeAccountPage() {
  const params = useParams();
  const employeeId = Number(Array.isArray(params?.id) ? params.id[0] : params?.id) || 0;
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const range = useMemo(
    () => ({ from: from || undefined, to: to || undefined }),
    [from, to],
  );
  const invalidRange = !!from && !!to && from > to;

  const account = useEmployeeAccount(isAdmin && !invalidRange ? employeeId : 0, range);
  const salaries = useEmployeeSalaries(isAdmin ? employeeId : 0);

  const [entryOpen, setEntryOpen] = useState(false);
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [toReverse, setToReverse] = useState<EmployeeAccountEntry | null>(null);
  const [salaryToDelete, setSalaryToDelete] = useState<EmployeeSalary | null>(null);
  const [exporting, setExporting] = useState(false);

  const latestSalaryId = salaries.data?.history[0]?.id;
  const deleteSalary = useEmployeeAccountAction(
    employeeId,
    (salaryId: number) => EmployeeAccountService.deleteSalary(employeeId, salaryId),
    "Sueldo eliminado",
  );

  if (status === "loading") {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!isAdmin) {
    return (
      <EmptyState>La cuenta corriente sólo está disponible para administradores.</EmptyState>
    );
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const name = (account.data?.employee.name ?? `empleado-${employeeId}`)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .toLowerCase();
      const suffix = [from, to].filter(Boolean).join("_a_") || "completa";
      await EmployeeAccountService.exportAccount(
        employeeId,
        range,
        `cuenta-corriente-${name}-${suffix}.xlsx`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo exportar");
    } finally {
      setExporting(false);
    }
  }

  const data = account.data;
  const currentSalary = salaries.data?.current ?? data?.currentSalary ?? null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {data ? (
          <SummaryTile
            label="Saldo actual"
            value={formatMoney(data.currentBalance)}
            caption={balanceCaption(data.currentBalance)}
            tone={Number(data.currentBalance) < 0 ? "negative" : "positive"}
          />
        ) : (
          <Skeleton className="h-[104px]" />
        )}
        <SummaryTile
          label="Sueldo acordado"
          value={currentSalary ? formatMoney(currentSalary.amount) : "Sin cargar"}
          caption={
            currentSalary
              ? `Vigente desde el ${formatDate(currentSalary.effectiveFrom)}`
              : "Cargá el sueldo acordado con el empleado"
          }
          action={
            <Button size="sm" variant="outline" onClick={() => setSalaryOpen(true)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Cambiar
            </Button>
          }
        />
        <SummaryTile
          compact={!!(data?.employee.bankCbu || data?.employee.bankAlias)}
          label="Datos de liquidación"
          value={
            data
              ? data.employee.bankCbu || data.employee.bankAlias || "Sin cargar"
              : "…"
          }
          caption={[
            data?.employee.bankCbu || data?.employee.bankAlias
              ? [data.employee.bankName, data.employee.bankCbu && data.employee.bankAlias]
                  .filter(Boolean)
                  .join(" · ") || "Para el reporte de depósitos"
              : "CBU o alias para el reporte de depósitos",
            data?.employee.hasAlimonyRetention
              ? `Con retención alimentaria${data.employee.alimonyReference ? ` (${data.employee.alimonyReference})` : ""}`
              : "Sin retención alimentaria",
          ].join(" · ")}
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={!data}
              onClick={() => setBankOpen(true)}
            >
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Editar
            </Button>
          }
        />
      </div>

      <PanelCard
        title="Cuenta corriente"
        description="Haber: lo que la empresa le debe al empleado. Debe: lo que se le pagó o descontó."
        actions={
          <>
            <Button
              variant="outline"
              onClick={exportExcel}
              disabled={exporting || invalidRange}
            >
              <FileDown className="mr-1.5 h-4 w-4" />
              {exporting ? "Exportando…" : "Exportar Excel"}
            </Button>
            <Button variant="outline" disabled={!data} onClick={() => setAdvanceOpen(true)}>
              <Banknote className="mr-1.5 h-4 w-4" />
              Adelanto en efectivo
            </Button>
            <Button onClick={() => setEntryOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo movimiento
            </Button>
          </>
        }
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Desde" htmlFor="account-from" className="w-40">
            <Input
              id="account-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Hasta" htmlFor="account-to" className="w-40">
            <Input
              id="account-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          {(from || to) && (
            <Button
              variant="ghost"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
            >
              Ver todo
            </Button>
          )}
          {invalidRange && (
            <p className="text-sm text-destructive">
              La fecha desde no puede ser posterior a la fecha hasta.
            </p>
          )}
        </div>

        {account.error ? (
          <QueryErrorState error={account.error} />
        ) : !data ? (
          <Skeleton className="h-48 w-full" />
        ) : data.entries.length === 0 && Number(data.openingBalance) === 0 ? (
          <EmptyState>
            No hay movimientos{from || to ? " en el período elegido" : ""}.
          </EmptyState>
        ) : (
          <SimpleTable
            headers={[
              "Fecha",
              "Categoría",
              "Medio de pago",
              "Detalle",
              { label: "Debe", align: "right" },
              { label: "Haber", align: "right" },
              { label: "Saldo", align: "right" },
              { label: "", srLabel: "Origen o acciones" },
            ]}
            footer={
              <tr>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell>Totales</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  {formatMoney(data.totalDebit)}
                </SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  {formatMoney(data.totalCredit)}
                </SimpleCell>
                <SimpleCell
                  className={cn(
                    "text-right tabular-nums",
                    Number(data.closingBalance) < 0 && "text-red-600",
                  )}
                >
                  {formatMoney(data.closingBalance)}
                </SimpleCell>
                <SimpleCell>{null}</SimpleCell>
              </tr>
            }
          >
            {from && (
              <tr className="text-muted-foreground italic">
                <SimpleCell>{formatDate(`${from}T00:00:00Z`)}</SimpleCell>
                <SimpleCell className="text-xs" >Saldo al inicio</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell>{null}</SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  {formatMoney(data.openingBalance)}
                </SimpleCell>
                <SimpleCell>{null}</SimpleCell>
              </tr>
            )}
            {data.entries.map((entry) => (
              <tr
                key={entry.id}
                className={cn(entry.reversed && "text-muted-foreground line-through decoration-muted-foreground/50")}
              >
                <SimpleCell className="whitespace-nowrap">{formatDate(entry.date)}</SimpleCell>
                <SimpleCell>{accountCategoryLabels[entry.category]}</SimpleCell>
                <SimpleCell>
                  {entry.paymentMethod ? paymentMethodLabels[entry.paymentMethod] : ""}
                </SimpleCell>
                <SimpleCell>
                  <div className="space-y-0.5">
                    <span>{[period(entry), entry.detail].filter(Boolean).join(" · ")}</span>
                    {entry.notes && (
                      <p className="text-xs text-muted-foreground no-underline">
                        {entry.notes}
                      </p>
                    )}
                  </div>
                </SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  <Amount value={entry.debit} />
                </SimpleCell>
                <SimpleCell className="text-right tabular-nums">
                  <Amount value={entry.credit} />
                </SimpleCell>
                <SimpleCell
                  className={cn(
                    "text-right font-medium tabular-nums",
                    Number(entry.balance) < 0 && "text-red-600",
                  )}
                >
                  {formatMoney(entry.balance)}
                </SimpleCell>
                <SimpleCell className="text-right">
                  {entry.reversed ? (
                    <StatusBadge tone="danger">Reversado</StatusBadge>
                  ) : entry.reversalOfId != null ? (
                    <StatusBadge tone="neutral">Reversa</StatusBadge>
                  ) : entry.paymentOrder ? (
                    <Link
                      href="/treasury"
                      title={`Orden ${entry.paymentOrder.number}: se corrige registrando la devolución en Tesorería`}
                    >
                      <StatusBadge tone="info">Tesorería</StatusBadge>
                    </Link>
                  ) : entry.payrollLine ? (
                    <Link
                      href="/payroll"
                      title="Generado por la liquidación de sueldos; se corrige anulándola"
                    >
                      <StatusBadge tone="info">Liquidación</StatusBadge>
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Reversar"
                      aria-label="Reversar movimiento"
                      onClick={() => setToReverse(entry)}
                    >
                      <Undo2 className="h-4 w-4" />
                    </Button>
                  )}
                </SimpleCell>
              </tr>
            ))}
          </SimpleTable>
        )}
      </PanelCard>

      <PanelCard
        title="Historial de sueldo acordado"
        description="Cada cambio queda registrado con su fecha de vigencia."
      >
        {salaries.error ? (
          <QueryErrorState error={salaries.error} />
        ) : !salaries.data ? (
          <Skeleton className="h-24 w-full" />
        ) : salaries.data.history.length === 0 ? (
          <EmptyState>Todavía no se cargó el sueldo acordado.</EmptyState>
        ) : (
          <SimpleTable
            minWidth={560}
            headers={[
              "Vigente desde",
              { label: "Importe", align: "right" },
              "Motivo",
              "Registró",
              { label: "", srLabel: "Acciones" },
            ]}
          >
            {salaries.data.history.map((salary) => (
              <tr key={salary.id}>
                <SimpleCell className="whitespace-nowrap">
                  {formatDate(salary.effectiveFrom)}
                  {salary.id === salaries.data?.current?.id && (
                    <span className="ml-2">
                      <StatusBadge tone="success">Vigente</StatusBadge>
                    </span>
                  )}
                </SimpleCell>
                <SimpleCell className="text-right tabular-nums">{formatMoney(salary.amount)}</SimpleCell>
                <SimpleCell>{salary.reason ?? ""}</SimpleCell>
                <SimpleCell>{salary.createdBy?.name ?? ""}</SimpleCell>
                <SimpleCell className="text-right">
                  {salary.id === latestSalaryId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Eliminar (sólo el último cargado)"
                      aria-label="Eliminar sueldo"
                      disabled={deleteSalary.isPending}
                      onClick={() => setSalaryToDelete(salary)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </SimpleCell>
              </tr>
            ))}
          </SimpleTable>
        )}
      </PanelCard>

      <AccountEntryDialog
        employeeId={employeeId}
        open={entryOpen}
        onOpenChange={setEntryOpen}
      />
      <SalaryDialog
        employeeId={employeeId}
        currentAmount={currentSalary?.amount}
        open={salaryOpen}
        onOpenChange={setSalaryOpen}
      />
      {data && (
        <CashAdvanceDialog
          employeeId={employeeId}
          employeeName={data.employee.name}
          companyId={data.employee.companyId}
          open={advanceOpen}
          onOpenChange={setAdvanceOpen}
        />
      )}
      {data && (
        <PaymentInfoDialog
          employeeId={employeeId}
          current={data.employee}
          open={bankOpen}
          onOpenChange={setBankOpen}
        />
      )}
      <ReverseEntryDialog
        employeeId={employeeId}
        entry={toReverse}
        onOpenChange={(open) => !open && setToReverse(null)}
      />
      <DeleteConfirmationDialog
        open={salaryToDelete != null}
        onOpenChange={(open) => !open && setSalaryToDelete(null)}
        title="Eliminar sueldo"
        description={
          salaryToDelete
            ? `Se elimina el sueldo de ${formatMoney(salaryToDelete.amount)} vigente desde el ${formatDate(salaryToDelete.effectiveFrom)}. Usalo sólo para corregir un error de carga; queda registrado en el historial del empleado.`
            : ""
        }
        confirmText="Eliminar"
        isLoading={deleteSalary.isPending}
        onConfirm={() => {
          if (!salaryToDelete) return;
          deleteSalary.mutate(salaryToDelete.id, {
            onSuccess: () => setSalaryToDelete(null),
          });
        }}
      />
    </div>
  );
}
