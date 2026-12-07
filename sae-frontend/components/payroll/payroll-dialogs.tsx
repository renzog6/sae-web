// filepath: sae-frontend/components/payroll/payroll-dialogs.tsx
"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormDialogShell } from "@/components/treasury/cash-box-dialogs";
import { Field, SelectField, formatMoney } from "@/components/treasury/treasury-ui";
import { todayAr } from "@/components/employees/employee-account-dialogs";
import { PayrollService } from "@/lib/api/employees/payroll.service";
import { usePayrollAction, usePayrollEmployees } from "@/lib/hooks/usePayroll";
import type { PayrollRun } from "@/lib/types/domain/payroll";

/**
 * Acepta "1594149.48", "1.594.149,48", "1594149,48" o "2.600.000" y devuelve
 * "1594149.48". Sin coma, los puntos seguidos de tres dígitos son de miles.
 */
export function normalizeMoney(value: string): string {
  const trimmed = value.replace(/\s|\$/g, "");
  if (trimmed.includes(",")) return trimmed.replace(/\./g, "").replace(",", ".");
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) return trimmed.replace(/\./g, "");
  return trimmed;
}

const MONEY = /^\d{1,13}(?:\.\d{1,2})?$/;

export function isValidMoney(value: string) {
  return MONEY.test(normalizeMoney(value));
}

/**
 * Muestra un importe con punto de miles y coma decimal: "2600000" → "2.600.000,00".
 * Si el texto no es un importe válido lo devuelve como está.
 */
export function formatMoneyInput(value: string): string {
  const normalized = normalizeMoney(value);
  if (!MONEY.test(normalized)) return value;
  const [int, dec = ""] = normalized.split(".");
  const grouped = int.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${grouped},${dec.padEnd(2, "0")}`;
}

// ── Fecha para confirmar o registrar depósitos ───────────────────────────

export function PayrollDateDialog({
  run,
  mode,
  onOpenChange,
}: {
  run: PayrollRun;
  mode: "confirm" | "deposits" | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [date, setDate] = useState(todayAr);
  const isConfirm = mode === "confirm";
  const action = usePayrollAction(
    () =>
      isConfirm
        ? PayrollService.confirm(run.id, { date })
        : PayrollService.registerDeposits(run.id, { date }),
    isConfirm ? "Liquidación confirmada: haberes acreditados" : "Depósitos registrados",
    () => onOpenChange(false),
  );
  const depositCount = run.lines.filter(
    (l) => Number(l.netDeposit) > 0 || Number(l.judicialDeposit) > 0,
  ).length;
  const missingNet = run.lines.filter((l) => !(Number(l.netDeposit) > 0)).length;
  const withoutSalary = run.lines.filter((l) => !(Number(l.salary) > 0));
  const blocked = isConfirm && withoutSalary.length > 0;
  const missingAlimony = run.lines.filter(
    (l) => l.hasAlimonyRetention && !(Number(l.judicialDeposit) > 0),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={mode != null}
      onOpenChange={onOpenChange}
      title={isConfirm ? `Confirmar liquidación ${run.periodLabel}` : "Registrar depósitos"}
      description={
        isConfirm
          ? "Se acreditan los haberes en la cuenta corriente de cada empleado. Después sólo se pueden corregir el neto y la retención; para cambiar haberes hay que anular la liquidación."
          : "Se debita en la cuenta de cada empleado el depósito en caja de ahorro y, si tiene, la retención alimentaria depositada en la cuenta judicial. Después ya no se puede editar la liquidación."
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          {isConfirm ? (
            <>
              {run.lines.length} empleados · Haberes{" "}
              <strong>{formatMoney(run.totals.salary)}</strong>
            </>
          ) : (
            <>
              {depositCount} empleados · Caja de ahorro{" "}
              <strong>{formatMoney(run.totals.netDeposit)}</strong>
              {Number(run.totals.judicialDeposit) > 0 && (
                <>
                  {" "}
                  · Retención alimentaria{" "}
                  <strong>{formatMoney(run.totals.judicialDeposit)}</strong>
                </>
              )}
            </>
          )}
        </div>
        {blocked && (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {withoutSalary.length === 1
              ? `${withoutSalary[0].employeeName} no tiene haberes cargados.`
              : `${withoutSalary.length} empleados no tienen haberes cargados (por ejemplo, ${withoutSalary
                  .slice(0, 3)
                  .map((l) => l.employeeName)
                  .join(", ")}).`}{" "}
            Cargá su sueldo o quitalos de la liquidación antes de confirmar.
          </p>
        )}
        {!isConfirm && missingNet > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {missingNet === 1
              ? "Un empleado no tiene neto del recibo cargado: no se le registra depósito."
              : `${missingNet} empleados no tienen neto del recibo cargado: no se les registra depósito.`}
          </p>
        )}
        {!isConfirm && missingAlimony.length > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Sin importe de retención alimentaria:{" "}
            {missingAlimony.map((l) => l.employeeName).join(", ")}. Si corresponde, cargalo
            antes de registrar los depósitos.
          </p>
        )}
        <Field
          label={isConfirm ? "Fecha de los haberes" : "Fecha de los depósitos"}
          htmlFor="payroll-date"
        >
          <Input
            id="payroll-date"
            type="date"
            required
            max={todayAr()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!date || blocked || action.isPending}>
            {action.isPending ? "Registrando…" : isConfirm ? "Confirmar" : "Registrar depósitos"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

// ── Anular ───────────────────────────────────────────────────────────────

export function ReversePayrollDialog({
  run,
  open,
  onOpenChange,
}: {
  run: PayrollRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const action = usePayrollAction(
    () => PayrollService.reverse(run.id, { reason: reason.trim() }),
    "Liquidación anulada",
    () => {
      setReason("");
      onOpenChange(false);
    },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim() && !action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={`Anular liquidación ${run.periodLabel}`}
      description="Se reversan los haberes y los depósitos que generó, con fecha de hoy. La liquidación queda en el historial como anulada y se puede volver a liquidar el mes."
    >
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Motivo" htmlFor="payroll-reverse-reason">
          <Input
            id="payroll-reverse-reason"
            required
            maxLength={191}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="destructive"
            disabled={!reason.trim() || action.isPending}
          >
            {action.isPending ? "Anulando…" : "Anular liquidación"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

// ── Agregar empleado ─────────────────────────────────────────────────────

export function AddEmployeeDialog({
  run,
  open,
  onOpenChange,
}: {
  run: PayrollRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const employees = usePayrollEmployees(open);
  const options = useMemo(() => {
    const inRun = new Set(run.lines.map((l) => l.employeeId));
    return (employees.data ?? [])
      .filter((e) => e.companyId === run.companyId && !inRun.has(e.id))
      .map((e) => ({
        id: e.id,
        label: `${e.person?.lastName ?? ""} ${e.person?.firstName ?? ""}`.trim(),
        status: e.status,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [employees.data, run]);
  const action = usePayrollAction(
    () => PayrollService.addLine(run.id, Number(employeeId)),
    "Empleado agregado",
    () => {
      setEmployeeId("");
      onOpenChange(false);
    },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (employeeId && !action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Agregar empleado"
      description="Por ejemplo, alguien dado de baja en el mes que todavía cobra. Se carga con el sueldo acordado vigente."
    >
      <form className="space-y-4" onSubmit={submit}>
        <SelectField
          id="payroll-add-employee"
          label="Empleado"
          required
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          disabled={employees.isLoading}
        >
          <option value="">
            {employees.isLoading
              ? "Cargando…"
              : options.length
                ? "Elegí un empleado"
                : "No hay otros empleados en la empresa"}
          </option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
              {o.status !== "ACTIVE" ? " (baja o suspendido)" : ""}
            </option>
          ))}
        </SelectField>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!employeeId || action.isPending}>
            {action.isPending ? "Agregando…" : "Agregar"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

// ── Celda editable de importe ────────────────────────────────────────────

export function MoneyCellInput({
  value,
  onChange,
  disabled,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label: string;
}): ReactNode {
  const invalid = value !== "" && !isValidMoney(value);
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid}
      inputMode="decimal"
      disabled={disabled}
      value={value}
      placeholder="0,00"
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => {
        if (e.target.value !== "" && isValidMoney(e.target.value)) {
          onChange(formatMoneyInput(e.target.value));
        }
      }}
      className={
        "h-8 w-36 text-right tabular-nums" +
        (invalid ? " border-destructive focus-visible:ring-destructive" : "")
      }
    />
  );
}
