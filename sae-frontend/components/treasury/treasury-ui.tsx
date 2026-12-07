"use client";

import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const controlClassName =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        htmlFor={htmlFor}
        className="text-sm font-medium leading-none text-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function SelectField({
  label,
  id,
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  children: ReactNode;
}) {
  return (
    <Field label={label} htmlFor={id} className={className}>
      <select id={id} className={controlClassName} {...props}>
        {children}
      </select>
    </Field>
  );
}

export function PanelCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Botones a la derecha del título */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="min-w-0 space-y-1.5">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function QueryErrorState({ error }: { error: unknown }) {
  const message =
    error instanceof Error ? error.message : "No se pudieron cargar los datos.";
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      {message}
    </div>
  );
}

export function DataTable({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            {headers.map((header) => (
              <th className="whitespace-nowrap px-3 py-2 font-medium" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
    </div>
  );
}

export function DataCell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <td className={cn("px-3 py-2.5 align-middle", className)}>{children}</td>
  );
}

const badgeTones = {
  neutral: "bg-muted text-foreground ring-border",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
} as const;

export type BadgeTone = keyof typeof badgeTones;

/** Tono de cada estado de tesorería */
export const statusTones: Record<string, BadgeTone> = {
  OPEN: "success",
  CLOSED: "neutral",
  DRAFT: "neutral",
  PENDING: "warning",
  PAID: "success",
  REVERSED: "danger",
  CANCELLED: "neutral",
  SUBMITTED: "info",
  APPROVED: "success",
  REJECTED: "danger",
};

export function StatusBadge({
  children,
  tone = "neutral",
  status,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  /** Si se indica, el tono sale de `statusTones` */
  status?: string;
}) {
  const resolved = status ? (statusTones[status] ?? tone) : tone;
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        badgeTones[resolved],
      )}
    >
      {children}
    </span>
  );
}

export function FormActions({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {children}
      {disabled && <span className="sr-only">Operación en curso</span>}
    </div>
  );
}

export function SubmitButton({
  children,
  disabled,
  variant,
}: {
  children: ReactNode;
  disabled?: boolean;
  variant?: "default" | "outline" | "secondary" | "destructive";
}) {
  return (
    <Button type="submit" disabled={disabled} variant={variant}>
      {children}
    </Button>
  );
}

export function formatMoney(value?: string | number | null) {
  const amount = Number(value ?? 0);
  return "$ " + new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function employeeName(employee?: {
  person?: { firstName?: string; lastName?: string } | null;
} | null) {
  return employee?.person
    ? `${employee.person.lastName}, ${employee.person.firstName}`
    : "—";
}

export function companyName(company?: {
  name?: string;
  businessName?: string | null;
} | null) {
  return company?.businessName || company?.name || "—";
}

export const purposeLabels: Record<string, string> = {
  EXPENSE: "Gasto",
  EMPLOYEE_ADVANCE: "Fondos a rendir",
  SALARY: "Sueldo",
  SALARY_ADVANCE: "Adelanto de sueldo",
  OTHER: "Otros",
};

export const movementLabels: Record<string, string> = {
  INCOME: "Ingreso",
  EXPENSE: "Egreso",
  TRANSFER_IN: "Transferencia recibida",
  TRANSFER_OUT: "Transferencia enviada",
  OPENING_BALANCE: "Saldo inicial",
  ADJUSTMENT: "Ajuste",
};

export const statusLabels: Record<string, string> = {
  OPEN: "Abierta",
  CLOSED: "Cerrada",
  DRAFT: "Borrador",
  PENDING: "Pendiente",
  PAID: "Pagada",
  REVERSED: "Reversada",
  CANCELLED: "Anulada",
  SUBMITTED: "Presentada",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
};
