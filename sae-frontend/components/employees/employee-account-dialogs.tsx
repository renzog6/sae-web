"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialogShell } from "@/components/treasury/cash-box-dialogs";
import { Field, SelectField, formatMoney } from "@/components/treasury/treasury-ui";
import { EmployeeAccountService } from "@/lib/api/employees/employee-account.service";
import { useEmployeeAccountAction } from "@/lib/hooks/useEmployeeAccount";
import {
  accountCategoryLabels,
  accountCategorySide,
  categoriesWithPaymentMethod,
  paymentMethodLabels,
  type EmployeeAccountCategory,
  type EmployeeAccountEntry,
  type EmployeePaymentMethod,
} from "@/lib/types/domain/employee-account";

/** Fecha de hoy en Argentina, YYYY-MM-DD */
export function todayAr() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const MONEY = /^\d{1,13}(?:\.\d{1,2})?$/;

function HelpText({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

// ── Sueldo acordado ──────────────────────────────────────────────────────

export function SalaryDialog({
  employeeId,
  currentAmount,
  open,
  onOpenChange,
}: {
  employeeId: number;
  currentAmount?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [amount, setAmount] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(todayAr);
  const [reason, setReason] = useState("");
  const action = useEmployeeAccountAction(
    employeeId,
    () =>
      EmployeeAccountService.createSalary(employeeId, {
        amount,
        effectiveFrom,
        reason: reason.trim() || undefined,
      }),
    "Sueldo registrado",
    () => {
      setAmount("");
      setReason("");
      onOpenChange(false);
    },
  );
  const valid = MONEY.test(amount) && Number(amount) > 0 && !!effectiveFrom;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && !action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Sueldo acordado"
      description="El nuevo sueldo rige desde la fecha indicada. Los meses ya liquidados no cambian."
    >
      <form className="space-y-4" onSubmit={submit}>
        {currentAmount && (
          <HelpText>Sueldo vigente: {formatMoney(currentAmount)}</HelpText>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Importe" htmlFor="salary-amount">
            <Input
              id="salary-amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Vigente desde" htmlFor="salary-from">
            <Input
              id="salary-from"
              type="date"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Motivo (opcional)" htmlFor="salary-reason">
          <Input
            id="salary-reason"
            maxLength={191}
            placeholder="Ej.: aumento por paritaria"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!valid || action.isPending}>
            {action.isPending ? "Guardando…" : "Guardar sueldo"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

// ── Movimiento ───────────────────────────────────────────────────────────

const CATEGORY_ORDER: EmployeeAccountCategory[] = [
  "HABERES",
  "PAGO",
  "ADELANTO",
  "OTRO_PAGO",
  "DESCUENTO",
  "AJUSTE",
  "SALDO_INICIAL",
];

const CATEGORY_HELP: Record<EmployeeAccountCategory, string> = {
  HABERES: "Sueldo del período. Va al haber: aumenta lo que la empresa le debe.",
  PAGO: "Depósito o efectivo entregado al empleado. Va al debe.",
  ADELANTO: "Adelanto de sueldo. Va al debe y se compensa con los próximos haberes.",
  OTRO_PAGO: "Gastos reintegrados, bonos u otros créditos. Va al haber.",
  DESCUENTO: "Descuento al empleado (celular, herramientas…). Va al debe.",
  AJUSTE: "Corrección administrativa. Elegí el lado e indicá el motivo.",
  SALDO_INICIAL: "Saldo con el que arranca la cuenta (sólo uno por empleado).",
};

export function AccountEntryDialog({
  employeeId,
  open,
  onOpenChange,
}: {
  employeeId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [category, setCategory] = useState<EmployeeAccountCategory>("HABERES");
  const [date, setDate] = useState(todayAr);
  const [amount, setAmount] = useState("");
  const [side, setSide] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [paymentMethod, setPaymentMethod] =
    useState<EmployeePaymentMethod>("DEPOSITO_CA");
  const [period, setPeriod] = useState(() => todayAr().slice(0, 7));
  const [detail, setDetail] = useState("");
  const [notes, setNotes] = useState("");

  const categorySide = accountCategorySide[category];
  const needsMethod = categoriesWithPaymentMethod.has(category);
  const needsPeriod = category === "HABERES";
  const needsDetail = category === "AJUSTE";

  function reset() {
    setAmount("");
    setDetail("");
    setNotes("");
  }

  const action = useEmployeeAccountAction(
    employeeId,
    () => {
      const [year, month] = period ? period.split("-").map(Number) : [];
      const signed =
        categorySide === "EITHER" && side === "DEBIT" ? `-${amount}` : amount;
      return EmployeeAccountService.createEntry(employeeId, {
        date,
        category,
        amount: signed,
        paymentMethod: needsMethod ? paymentMethod : undefined,
        detail: detail.trim() || undefined,
        periodYear: period ? year : undefined,
        periodMonth: period ? month : undefined,
        notes: notes.trim() || undefined,
      });
    },
    "Movimiento registrado",
    () => {
      reset();
      onOpenChange(false);
    },
  );

  const valid =
    MONEY.test(amount) &&
    Number(amount) > 0 &&
    !!date &&
    (!needsPeriod || !!period) &&
    (!needsDetail || detail.trim().length > 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && !action.isPending) action.mutate(undefined);
  }

  const effectiveSide = categorySide === "EITHER" ? side : categorySide;

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Nuevo movimiento"
      description="Los movimientos no se editan ni se borran: un error se corrige reversando el movimiento."
    >
      <form className="space-y-4" onSubmit={submit}>
        <SelectField
          id="entry-category"
          label="Categoría"
          value={category}
          onChange={(e) => setCategory(e.target.value as EmployeeAccountCategory)}
        >
          {CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {accountCategoryLabels[c]}
            </option>
          ))}
        </SelectField>
        <HelpText>{CATEGORY_HELP[category]}</HelpText>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha" htmlFor="entry-date">
            <Input
              id="entry-date"
              type="date"
              required
              max={todayAr()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Importe" htmlFor="entry-amount">
            <Input
              id="entry-amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        </div>

        {categorySide === "EITHER" && (
          <SelectField
            id="entry-side"
            label="Lado"
            value={side}
            onChange={(e) => setSide(e.target.value as "CREDIT" | "DEBIT")}
          >
            <option value="CREDIT">Haber: la empresa le debe al empleado</option>
            <option value="DEBIT">Debe: el empleado le debe a la empresa</option>
          </SelectField>
        )}

        {needsMethod && (
          <SelectField
            id="entry-method"
            label="Medio de pago"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as EmployeePaymentMethod)
            }
          >
            {(Object.keys(paymentMethodLabels) as EmployeePaymentMethod[]).map(
              (m) => (
                <option key={m} value={m}>
                  {paymentMethodLabels[m]}
                </option>
              ),
            )}
          </SelectField>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={needsPeriod ? "Período liquidado" : "Período (opcional)"}
            htmlFor="entry-period"
          >
            <Input
              id="entry-period"
              type="month"
              required={needsPeriod}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </Field>
          <Field
            label={needsDetail ? "Detalle (motivo)" : "Detalle (opcional)"}
            htmlFor="entry-detail"
          >
            <Input
              id="entry-detail"
              maxLength={191}
              required={needsDetail}
              placeholder={
                category === "PAGO" ? "Ej.: Retención alimentos" : undefined
              }
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Observaciones (opcional)" htmlFor="entry-notes">
          <Textarea
            id="entry-notes"
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>

        {MONEY.test(amount) && Number(amount) > 0 && (
          <p className="rounded-md bg-muted/50 px-3 py-2 text-sm">
            Se registra {formatMoney(amount)} en el{" "}
            <strong>{effectiveSide === "CREDIT" ? "haber" : "debe"}</strong>.
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!valid || action.isPending}>
            {action.isPending ? "Guardando…" : "Registrar"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

// ── Reversa ──────────────────────────────────────────────────────────────

export function ReverseEntryDialog({
  employeeId,
  entry,
  onOpenChange,
}: {
  employeeId: number;
  entry: EmployeeAccountEntry | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const action = useEmployeeAccountAction(
    employeeId,
    () =>
      EmployeeAccountService.reverseEntry(employeeId, entry!.id, {
        reason: reason.trim(),
      }),
    "Movimiento reversado",
    () => {
      setReason("");
      onOpenChange(false);
    },
  );
  const amount = entry
    ? Number(entry.debit) > 0
      ? entry.debit
      : entry.credit
    : "0";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (entry && reason.trim() && !action.isPending) action.mutate(undefined);
  }

  return (
    <FormDialogShell
      open={entry != null}
      onOpenChange={onOpenChange}
      title="Reversar movimiento"
      description="Se registra un movimiento opuesto con fecha de hoy. El original queda en el historial marcado como reversado."
    >
      {entry && (
        <form className="space-y-4" onSubmit={submit}>
          <p className="rounded-md bg-muted/50 px-3 py-2 text-sm">
            {accountCategoryLabels[entry.category]}
            {entry.detail ? ` · ${entry.detail}` : ""} ·{" "}
            <strong>{formatMoney(amount)}</strong> en el{" "}
            {Number(entry.debit) > 0 ? "debe" : "haber"}
          </p>
          <Field label="Motivo" htmlFor="reverse-reason">
            <Input
              id="reverse-reason"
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
              {action.isPending ? "Reversando…" : "Reversar"}
            </Button>
          </DialogFooter>
        </form>
      )}
    </FormDialogShell>
  );
}
