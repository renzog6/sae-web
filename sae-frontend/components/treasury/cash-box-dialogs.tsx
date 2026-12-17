"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CompaniesService } from "@/lib/api/companies/companies.service";
import { ApiClient } from "@/lib/api/apiClient";
import { useDefaultCompanyId } from "@/lib/hooks/useActiveCompany";
import {
  TreasuryService,
  type CreateCashBoxDto,
  type CreateCashMovementDto,
} from "@/lib/api/treasury/treasury.service";
import {
  useTreasuryAction,
  useTreasuryCategories,
  treasuryQueryKeys,
} from "@/lib/hooks/useTreasury";
import type {
  CashBox,
  CashMovement,
  TreasuryCompany,
  TreasuryCustodian,
  TreasuryEmployee,
} from "@/lib/types/domain/treasury";
import { cn } from "@/lib/utils";
import {
  companyName,
  Field,
  formatMoney,
  QueryErrorState,
  SelectField,
} from "./treasury-ui";

const today = () => new Date().toISOString().slice(0, 10);

export function FormDialogShell({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn("max-h-[90vh] overflow-y-auto sm:max-w-lg", className)}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function HelpText({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/* -------------------------------------------------------------------------- */
/* Nueva caja                                                                 */
/* -------------------------------------------------------------------------- */

export function CreateCashBoxDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (box: CashBox) => void;
}) {
  const defaultCompanyId = useDefaultCompanyId();
  // Todas las empresas habilitadas: la empresa se puede cambiar en el formulario.
  const { data: cashBoxes = [] } = useQuery({
    queryKey: [...treasuryQueryKeys.cashBoxes, "all-companies"],
    queryFn: TreasuryService.getCashBoxesAllCompanies,
    enabled: open,
  });
  const companiesQuery = useQuery({
    queryKey: ["companies", "treasury-select", "own"],
    queryFn: () => CompaniesService.getAll({ limit: 0, isOwn: true }),
    enabled: open,
  });
  const employeesQuery = useQuery({
    queryKey: ["employees", "treasury-select", "all-companies"],
    queryFn: () =>
      ApiClient.get<{ data: unknown[] }>("/employees?limit=0", {
        headers: { "X-Company-Id": "all" },
      }),
    enabled: open,
  });
  const custodiansQuery = useQuery({
    queryKey: ["treasury", "custodians"],
    queryFn: TreasuryService.getCustodians,
    enabled: open,
  });
  const companies = (companiesQuery.data?.data ?? []) as TreasuryCompany[];
  const employees = (employeesQuery.data?.data ?? []) as TreasuryEmployee[];
  const custodians = (custodiansQuery.data ?? []) as TreasuryCustodian[];

  const [companyId, setCompanyId] = useState(0);
  const [type, setType] = useState<CreateCashBoxDto["type"]>("MAIN");
  const [responsibleUserId, setResponsibleUserId] = useState(0);

  // Empresa por defecto: la activa (o la del usuario con "Todas"), o la única que haya
  useEffect(() => {
    if (!open || companyId || companies.length === 0) return;
    const own = companies.find((c) => c.id === defaultCompanyId);
    setCompanyId(own?.id ?? (companies.length === 1 ? companies[0].id : 0));
  }, [open, companies, companyId, defaultCompanyId]);

  const parentBoxes = cashBoxes.filter(
    (box) => box.status === "OPEN" && box.companyId === companyId,
  );
  const companyEmployees = useMemo(
    () =>
      employees
        .filter((e) => e.status === "ACTIVE" && e.companyId === companyId)
        .sort((a, b) =>
          `${a.person.lastName} ${a.person.firstName}`.localeCompare(
            `${b.person.lastName} ${b.person.firstName}`,
          ),
        ),
    [employees, companyId],
  );
  // `companyIds` = empresa por defecto + habilitadas. Si el backend todavía no
  // la envía (versión anterior desplegada), se usa la empresa por defecto.
  const companyCustodians = custodians.filter((c) =>
    (c.companyIds ?? [c.companyId]).includes(companyId),
  );

  const createCashBox = useTreasuryAction<CreateCashBoxDto, CashBox>(
    TreasuryService.createCashBox,
    "Caja creada",
  );

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setType("MAIN");
      setResponsibleUserId(0);
      setCompanyId(0);
    }
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const optionalId = (name: string) =>
      values.get(name) ? Number(values.get(name)) : undefined;
    createCashBox.mutate(
      {
        name: String(values.get("name")).trim(),
        description: String(values.get("description") ?? "").trim() || undefined,
        type,
        initialBalance: String(values.get("initialBalance") || "0"),
        companyId,
        parentId: type === "SECONDARY" ? optionalId("parentId") : undefined,
        custodianEmployeeId: optionalId("custodianEmployeeId"),
        responsibleUserId: responsibleUserId || undefined,
      },
      {
        onSuccess: (box) => {
          close(false);
          onCreated?.(box);
        },
      },
    );
  }

  const loading =
    companiesQuery.isLoading || employeesQuery.isLoading || custodiansQuery.isLoading;
  const loadError =
    companiesQuery.error ?? employeesQuery.error ?? custodiansQuery.error;

  return (
    <FormDialogShell
      open={open}
      onOpenChange={close}
      title="Nueva caja"
      description="El saldo inicial es la base del libro de movimientos de la caja."
    >
      {loadError && <QueryErrorState error={loadError} />}
      <form className="grid gap-4" onSubmit={submit}>
        <Field label="Nombre" htmlFor="cashbox-name">
          <Input
            id="cashbox-name"
            name="name"
            maxLength={255}
            placeholder="Ej.: Caja central, Caja chica taller"
            required
            autoFocus
          />
        </Field>

        <div className="grid gap-2">
          <span className="text-sm font-medium">Tipo</span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            {(
              [
                ["MAIN", "Principal", "Caja central de la empresa"],
                ["SECONDARY", "Secundaria", "Caja chica a cargo de alguien"],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={type === value}
                onClick={() => setType(value)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  type === value
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "hover:bg-muted/50",
                )}
              >
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="cashbox-company"
            label="Empresa"
            required
            value={companyId || ""}
            onChange={(event) => {
              setCompanyId(Number(event.target.value));
              setResponsibleUserId(0);
            }}
            disabled={companiesQuery.isLoading}
          >
            <option value="" disabled>
              {companiesQuery.isLoading ? "Cargando…" : "Seleccioná una empresa"}
            </option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {companyName(company)}
              </option>
            ))}
          </SelectField>
          <Field label="Saldo inicial" htmlFor="cashbox-balance">
            <Input
              id="cashbox-balance"
              name="initialBalance"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              defaultValue="0"
              required
            />
          </Field>
        </div>

        {type === "SECONDARY" && (
          <SelectField
            id="cashbox-parent"
            name="parentId"
            label="Depende de (opcional)"
            defaultValue=""
          >
            <option value="">Sin caja principal</option>
            {parentBoxes.map((box) => (
              <option key={box.id} value={box.id}>
                {box.name}
              </option>
            ))}
          </SelectField>
        )}

        <fieldset className="grid gap-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Responsable</legend>
          <SelectField
            key={`employee-${companyId}`}
            id="cashbox-custodian"
            name="custodianEmployeeId"
            label="Empleado a cargo"
            defaultValue=""
            required={responsibleUserId > 0}
            disabled={!companyId}
          >
            <option value="">Sin empleado</option>
            {companyEmployees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.person.lastName}, {employee.person.firstName}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="cashbox-responsible-user"
            label="Usuario que la opera"
            value={responsibleUserId || ""}
            onChange={(event) => setResponsibleUserId(Number(event.target.value))}
            disabled={!companyId}
          >
            <option value="">Sólo administradores</option>
            {companyCustodians.map((custodian) => (
              <option key={custodian.id} value={custodian.id}>
                {custodian.name} ({custodian.username})
              </option>
            ))}
          </SelectField>
          <HelpText>
            Un usuario sin rol de administrador sólo ve las cajas que tiene
            asignadas. Si asignás un usuario, indicá también el empleado a cargo.
          </HelpText>
        </fieldset>

        <Field label="Descripción (opcional)" htmlFor="cashbox-description">
          <Input id="cashbox-description" name="description" maxLength={191} />
        </Field>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={createCashBox.isPending || loading || !companyId}
          >
            {createCashBox.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Crear caja
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Movimiento manual: ingreso, egreso o ajuste                                */
/* -------------------------------------------------------------------------- */

export type ManualMovementType = CreateCashMovementDto["type"];

const movementCopy: Record<
  ManualMovementType,
  { title: string; description: string; party: string; submit: string }
> = {
  INCOME: {
    title: "Registrar ingreso",
    description: "Entra dinero a la caja. Se emite un recibo de ingreso.",
    party: "Recibido de",
    submit: "Registrar ingreso",
  },
  EXPENSE: {
    title: "Registrar egreso",
    description: "Sale dinero de la caja. Se emite un recibo de egreso.",
    party: "Pagado a",
    submit: "Registrar egreso",
  },
  ADJUSTMENT: {
    title: "Registrar ajuste",
    description:
      "Corrige el saldo sin un tercero de por medio (por ejemplo, una diferencia de arqueo).",
    party: "",
    submit: "Registrar ajuste",
  },
};

export function MovementDialog({
  box,
  type,
  onOpenChange,
  onCreated,
}: {
  box: CashBox;
  /** null = cerrado */
  type: ManualMovementType | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: (movement: CashMovement) => void;
}) {
  const open = type !== null;
  // Conserva el último tipo mientras el diálogo se cierra, para que la
  // animación no muestre por un instante el texto de «ingreso»
  const [lastType, setLastType] = useState<ManualMovementType>("INCOME");
  useEffect(() => {
    if (type) setLastType(type);
  }, [type]);
  const current = type ?? lastType;
  const copy = movementCopy[current];
  const { data: categories = [], isError: categoriesError, error } =
    useTreasuryCategories();
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    if (open) {
      setCategory("");
      setAmount("");
    }
  }, [open, type]);

  const createMovement = useTreasuryAction<CreateCashMovementDto, CashMovement>(
    (dto) => TreasuryService.createMovement(box.id, dto),
    current === "INCOME"
      ? "Ingreso registrado"
      : current === "EXPENSE"
        ? "Egreso registrado"
        : "Ajuste registrado",
  );

  const numericAmount = Number(amount);
  const balanceAfter =
    Number(box.currentBalance) +
    (current === "EXPENSE" ? -1 : 1) * (Number.isFinite(numericAmount) ? numericAmount : 0);
  const overdraft = current !== "INCOME" && balanceAfter < 0;
  // «Otros» no dice en qué se gastó: el concepto pasa a ser obligatorio
  const descriptionRequired =
    current === "ADJUSTMENT" || (current === "EXPENSE" && category === "OTHER");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    const dto: CreateCashMovementDto = {
      type: current,
      amount,
      description: text("description"),
      movementDate: text("movementDate"),
      ...(current !== "ADJUSTMENT"
        ? {
            counterpartyName: text("counterpartyName"),
            counterpartyDocument: text("counterpartyDocument"),
            counterpartyAddress: text("counterpartyAddress"),
          }
        : {}),
      ...(current === "EXPENSE"
        ? {
            purpose: "EXPENSE",
            expenseCategoryCode: category || undefined,
          }
        : {}),
    };
    createMovement.mutate(dto, {
      onSuccess: (movement) => {
        onOpenChange(false);
        onCreated?.(movement);
      },
    });
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={copy.title}
      description={`${box.name} · ${copy.description}`}
    >
      <form key={`${type}`} className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Importe" htmlFor="movement-amount">
            <Input
              id="movement-amount"
              name="amount"
              type="number"
              inputMode="decimal"
              min={current === "ADJUSTMENT" ? undefined : "0.01"}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Fecha" htmlFor="movement-date">
            <Input
              id="movement-date"
              name="movementDate"
              type="date"
              defaultValue={today()}
              max={today()}
            />
          </Field>
        </div>
        <p
          className={cn(
            "-mt-2 text-xs",
            overdraft ? "text-destructive" : "text-muted-foreground",
          )}
        >
          Saldo actual {formatMoney(box.currentBalance)}
          {amount && ` → queda ${formatMoney(balanceAfter)}`}
          {overdraft && " · no alcanza el saldo"}
          {current === "ADJUSTMENT" && " · usá un importe negativo para restar"}
        </p>

        {current === "EXPENSE" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="movement-category"
              name="expenseCategoryCode"
              label="Categoría"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            >
              <option value="" disabled>
                Seleccioná…
              </option>
              {categories
                .filter((c) => c.isActive !== false)
                // «Otros» al final de la lista
                .sort((a, b) =>
                  a.code === "OTHER" ? 1 : b.code === "OTHER" ? -1 : a.name.localeCompare(b.name),
                )
                .map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
            </SelectField>
          </div>
        )}
        {categoriesError && current === "EXPENSE" && <QueryErrorState error={error} />}

        <Field
          label={descriptionRequired ? "Concepto" : "Concepto (recomendado)"}
          htmlFor="movement-description"
        >
          <Textarea
            id="movement-description"
            name="description"
            maxLength={191}
            rows={2}
            placeholder={
              current === "ADJUSTMENT"
                ? "Motivo del ajuste"
                : "Qué se cobró o pagó; sale impreso en el recibo"
            }
            required={descriptionRequired}
          />
        </Field>

        {current !== "ADJUSTMENT" && (
          <fieldset className="grid gap-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Datos para el recibo</legend>
            <Field label={copy.party} htmlFor="movement-counterparty">
              <Input
                id="movement-counterparty"
                name="counterpartyName"
                maxLength={191}
                placeholder="Nombre o razón social"
                required
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-[0.8fr_1.2fr]">
              <Field label="CUIT / CUIL / DNI" htmlFor="movement-document">
                <Input
                  id="movement-document"
                  name="counterpartyDocument"
                  maxLength={191}
                  placeholder="Opcional"
                />
              </Field>
              <Field label="Domicilio" htmlFor="movement-address">
                <Input
                  id="movement-address"
                  name="counterpartyAddress"
                  maxLength={191}
                  placeholder="Opcional"
                />
              </Field>
            </div>
          </fieldset>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={createMovement.isPending || !amount}
            variant={current === "EXPENSE" ? "destructive" : "default"}
          >
            {createMovement.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {copy.submit}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Cierre y arqueo                                                            */
/* -------------------------------------------------------------------------- */

export function CloseCashBoxDialog({
  box,
  open,
  onOpenChange,
}: {
  box: CashBox;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [counted, setCounted] = useState("");
  const closeCashBox = useTreasuryAction<
    { countedBalance: string; observations?: string },
    unknown
  >((dto) => TreasuryService.closeCashBox(box.id, dto), "Caja cerrada");
  const { reset } = closeCashBox;
  useEffect(() => {
    if (open) {
      setCounted("");
      reset();
    }
  }, [open, reset]);
  const difference = counted ? Number(counted) - Number(box.currentBalance) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    closeCashBox.mutate(
      {
        countedBalance: counted,
        observations: String(values.get("observations") ?? "").trim() || undefined,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={`Cerrar ${box.name}`}
      description="Contá el efectivo: se registra el saldo del sistema, el arqueo y la diferencia. Una caja cerrada no admite más movimientos."
    >
      <form className="grid gap-4" onSubmit={submit}>
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Saldo del sistema</dt>
            <dd className="font-semibold tabular-nums">{formatMoney(box.currentBalance)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Diferencia</dt>
            <dd
              className={cn(
                "font-semibold tabular-nums",
                difference === null
                  ? "text-muted-foreground"
                  : difference === 0
                    ? "text-emerald-600"
                    : "text-destructive",
              )}
            >
              {difference === null ? "—" : formatMoney(difference)}
            </dd>
          </div>
        </dl>
        <Field label="Efectivo contado" htmlFor="counted-balance">
          <Input
            id="counted-balance"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            required
            autoFocus
          />
        </Field>
        <Field label="Observaciones" htmlFor="closure-observations">
          <Textarea
            id="closure-observations"
            name="observations"
            maxLength={191}
            rows={2}
            placeholder={difference ? "Explicá la diferencia" : undefined}
          />
        </Field>
        {closeCashBox.isError && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {closeCashBox.error instanceof Error
              ? closeCashBox.error.message
              : "No se pudo cerrar la caja"}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="destructive"
            disabled={closeCashBox.isPending || counted === ""}
          >
            {closeCashBox.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Cerrar caja
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Reversa con motivo                                                         */
/* -------------------------------------------------------------------------- */

export function ReverseDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  onConfirm,
  confirmLabel = "Reversar",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  pending?: boolean;
  onConfirm: (reason: string) => void;
  confirmLabel?: string;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
        }}
      >
        <Field label="Motivo" htmlFor="reverse-reason">
          <Textarea
            id="reverse-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={191}
            rows={3}
            required
            autoFocus
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" variant="destructive" disabled={pending || !reason.trim()}>
            {pending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Confirmación simple                                                        */
/* -------------------------------------------------------------------------- */

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <FormDialogShell open={open} onOpenChange={onOpenChange} title={title}>
      <div className="text-sm text-muted-foreground">{description}</div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="button" disabled={pending} onClick={onConfirm} autoFocus>
          {pending && <Loader2 className="mr-2 size-4 animate-spin" />}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </FormDialogShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Vista previa del recibo                                                    */
/* -------------------------------------------------------------------------- */

export function ReceiptPreviewDialog({
  movement,
  onOpenChange,
}: {
  movement: Pick<CashMovement, "id" | "receiptNumber"> | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = movement !== null;
  const query = useQuery({
    queryKey: ["treasury", "receipt", movement?.id],
    queryFn: () => TreasuryService.getMovementReceipt(movement!.id),
    enabled: open,
    staleTime: Infinity,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(query.data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [query.data]);

  const fileName = `${movement?.receiptNumber ?? "recibo"}.pdf`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] flex-col gap-3 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Recibo {movement?.receiptNumber}</DialogTitle>
          <DialogDescription>
            Comprobante interno, con original y duplicado en una hoja A4.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/30">
          {query.isError ? (
            <div className="p-4">
              <QueryErrorState error={query.error} />
            </div>
          ) : url ? (
            <iframe
              src={url}
              title={`Recibo ${movement?.receiptNumber ?? ""}`}
              className="size-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Cargando recibo…
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={!url}
            onClick={() => window.open(url!, "_blank", "noopener")}
          >
            <Printer className="mr-2 size-4" />
            Abrir para imprimir
          </Button>
          <Button type="button" disabled={!url} asChild={!!url}>
            {url ? (
              <a href={url} download={fileName}>
                <Download className="mr-2 size-4" />
                Descargar
              </a>
            ) : (
              <span>
                <Download className="mr-2 size-4" />
                Descargar
              </span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Exportar movimientos a Excel                                               */
/* -------------------------------------------------------------------------- */

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type RangePreset = "month" | "lastMonth" | "30d" | "year" | "all" | "custom";

function presetRange(preset: RangePreset): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case "month":
      return { from: isoDate(new Date(y, m, 1)), to: isoDate(now) };
    case "lastMonth":
      return { from: isoDate(new Date(y, m - 1, 1)), to: isoDate(new Date(y, m, 0)) };
    case "30d":
      return { from: isoDate(new Date(y, m, now.getDate() - 29)), to: isoDate(now) };
    case "year":
      return { from: isoDate(new Date(y, 0, 1)), to: isoDate(now) };
    default:
      return { from: "", to: "" };
  }
}

const rangePresets: Array<{ value: RangePreset; label: string }> = [
  { value: "month", label: "Este mes" },
  { value: "lastMonth", label: "Mes anterior" },
  { value: "30d", label: "Últimos 30 días" },
  { value: "year", label: "Este año" },
  { value: "all", label: "Todo" },
];

export function ExportMovementsDialog({
  box,
  open,
  onOpenChange,
}: {
  box: CashBox;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [preset, setPreset] = useState<RangePreset>("month");
  const [range, setRange] = useState(() => presetRange("month"));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (open) {
      setPreset("month");
      setRange(presetRange("month"));
      setError(null);
    }
  }, [open]);

  const choose = (value: RangePreset) => {
    setPreset(value);
    setRange(presetRange(value));
  };
  const invalid = !!range.from && !!range.to && range.from > range.to;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const slug = box.name
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();
      const period = [range.from, range.to].filter(Boolean).join("_a_") || "completo";
      await TreasuryService.exportMovements(
        box.id,
        { from: range.from || undefined, to: range.to || undefined },
        `movimientos-${slug || "caja"}-${period}.xlsx`,
      );
      onOpenChange(false);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Exportar movimientos"
      description={`${box.name} · Planilla Excel con el saldo al inicio del período, el saldo de cada movimiento y los totales.`}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Período">
          {rangePresets.map((p) => (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={preset === p.value}
              onClick={() => choose(p.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                preset === p.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Desde" htmlFor="export-from">
            <Input
              id="export-from"
              type="date"
              value={range.from}
              max={range.to || undefined}
              onChange={(e) => {
                setPreset("custom");
                setRange((r) => ({ ...r, from: e.target.value }));
              }}
            />
          </Field>
          <Field label="Hasta" htmlFor="export-to">
            <Input
              id="export-to"
              type="date"
              value={range.to}
              min={range.from || undefined}
              onChange={(e) => {
                setPreset("custom");
                setRange((r) => ({ ...r, to: e.target.value }));
              }}
            />
          </Field>
        </div>
        <HelpText>
          {invalid
            ? "La fecha desde no puede ser posterior a la fecha hasta."
            : !range.from && !range.to
              ? "Sin fechas se exportan todos los movimientos de la caja."
              : "Las dos fechas se incluyen. Dejá una vacía para no limitar ese extremo."}
        </HelpText>
        {error != null && <QueryErrorState error={error} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending || invalid}>
            {pending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="mr-2 size-4" />
            )}
            Descargar Excel
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}
