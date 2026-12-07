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
import { useTreasuryCashBoxes } from "@/lib/hooks/useTreasury";
import type { PayrollRun } from "@/lib/types/domain/payroll";
import { formatMoneyInput, isValidMoney, normalizeMoney } from "@/lib/money-input";

export { formatMoneyInput, isValidMoney, normalizeMoney };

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
      description="Se reversan los haberes y los depósitos que generó, con fecha de hoy, y se anulan las órdenes de efectivo pendientes. Si ya se pagó efectivo, primero registrá la devolución en Tesorería. La liquidación queda como anulada y se puede volver a liquidar el mes."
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

// ── Pagos en efectivo por Tesorería ──────────────────────────────────────

/**
 * Genera una orden «Sueldo» pendiente en Tesorería por empleado. El importe
 * arranca en el efectivo que falta (sugerido − ya ordenado) y se puede
 * redondear; la diferencia queda como saldo en la cuenta corriente.
 */
export function CashOrdersDialog({
  run,
  open,
  onOpenChange,
}: {
  run: PayrollRun;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const boxes = useTreasuryCashBoxes();
  const openBoxes = useMemo(
    () =>
      (boxes.data ?? []).filter((b) => b.status === "OPEN" && b.companyId === run.companyId),
    [boxes.data, run.companyId],
  );
  const [boxId, setBoxId] = useState<number>();
  const box = openBoxes.find((b) => b.id === boxId) ?? openBoxes[0];

  // Filas que pueden recibir una orden: sin otra pendiente.
  const candidates = useMemo(
    () => run.lines.filter((l) => !l.cashOrders.some((o) => o.status === "PENDING")),
    [run.lines],
  );
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const amountOf = (lineId: number, fallback: string) =>
    amounts[lineId] ?? (Number(fallback) > 0 ? formatMoneyInput(fallback) : "");
  // Por defecto, sólo las filas sin efectivo pagado: si ya se pagó un importe
  // redondeado, el resto queda como saldo de la cuenta.
  const paidLines = useMemo(
    () => new Set(run.lines.filter((l) => Number(l.cashPaid) > 0).map((l) => l.id)),
    [run.lines],
  );
  const isSelected = (lineId: number, fallback: string) =>
    selected[lineId] ?? (Number(fallback) > 0 && !paidLines.has(lineId));

  const chosen = candidates
    .filter((l) => isSelected(l.id, l.cashRemaining))
    .map((l) => ({ line: l, amount: amountOf(l.id, l.cashRemaining) }));
  const invalid = chosen.some((c) => !isValidMoney(c.amount) || !(Number(normalizeMoney(c.amount)) > 0));
  const total = chosen.reduce(
    (t, c) => t + (isValidMoney(c.amount) ? Number(normalizeMoney(c.amount)) : 0),
    0,
  );
  const balance = box ? Number(box.currentBalance) : 0;

  const action = usePayrollAction(
    () =>
      PayrollService.createCashOrders(run.id, {
        cashBoxId: box!.id,
        lines: chosen.map((c) => ({ lineId: c.line.id, amount: normalizeMoney(c.amount) })),
      }).then((r) => r.data),
    `${chosen.length === 1 ? "Orden de pago creada" : `${chosen.length} órdenes de pago creadas`} en Tesorería`,
    () => {
      setAmounts({});
      setSelected({});
      onOpenChange(false);
    },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (box && chosen.length > 0 && !invalid && !action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={`Pagos en efectivo · ${run.periodLabel}`}
      description="Se crea una orden de pago «Sueldo» pendiente por empleado. El cajero la paga desde Tesorería y recién ahí se debita «Pago / Efectivo» en la cuenta corriente."
      className="sm:max-w-3xl"
    >
      <form className="space-y-4" onSubmit={submit}>
        {boxes.isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando cajas…</p>
        ) : openBoxes.length === 0 ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            La empresa no tiene una caja abierta. Abrí una en Tesorería para generar los pagos.
          </p>
        ) : (
          <SelectField
            id="payroll-cash-box"
            label="Caja"
            value={box?.id ?? ""}
            onChange={(e) => setBoxId(Number(e.target.value))}
            required
          >
            {openBoxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · saldo {formatMoney(b.currentBalance)}
              </option>
            ))}
          </SelectField>
        )}

        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todos los empleados tienen una orden de efectivo pendiente de pago.
          </p>
        ) : (
          <div className="max-h-[50vh] overflow-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/80 text-xs text-muted-foreground">
                <tr>
                  <th className="w-8 px-3 py-2" />
                  <th className="px-3 py-2 text-left font-medium">Empleado</th>
                  <th className="px-3 py-2 text-right font-medium">Sugerido</th>
                  <th className="px-3 py-2 text-right font-medium">Ya pagado</th>
                  <th className="px-3 py-2 text-right font-medium">A pagar</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((line) => {
                  const checked = isSelected(line.id, line.cashRemaining);
                  return (
                    <tr key={line.id} className="border-t">
                      <td className="px-3 py-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Pagar a ${line.employeeName}`}
                          className="h-4 w-4 accent-primary"
                          checked={checked}
                          onChange={(e) =>
                            setSelected((p) => ({ ...p, [line.id]: e.target.checked }))
                          }
                        />
                      </td>
                      <td className="px-3 py-1.5">{line.employeeName}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                        {formatMoney(line.suggestedCash)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-muted-foreground">
                        {Number(line.cashPaid) > 0 ? formatMoney(line.cashPaid) : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <MoneyCellInput
                          label={`Efectivo a pagar a ${line.employeeName}`}
                          value={amountOf(line.id, line.cashRemaining)}
                          disabled={!checked}
                          onChange={(v) => setAmounts((p) => ({ ...p, [line.id]: v }))}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            {chosen.length} {chosen.length === 1 ? "orden" : "órdenes"} · total{" "}
            <strong className="text-foreground">{formatMoney(total)}</strong>
          </span>
          {box && total > balance && (
            <span className="text-amber-700">
              La caja tiene {formatMoney(balance)}: alcanza para emitir, no para pagar todo.
            </span>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={!box || chosen.length === 0 || invalid || action.isPending}
          >
            {action.isPending ? "Generando…" : "Generar órdenes"}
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
