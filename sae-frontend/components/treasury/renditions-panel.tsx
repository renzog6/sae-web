"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ClipboardList, Plus, Send, X } from "lucide-react";
import { EmployeesService } from "@/lib/api/employees/employees.service";
import {
  TreasuryService,
  type CreateCashRenditionDto,
  type CreateRenditionItemDto,
} from "@/lib/api/treasury/treasury.service";
import {
  useTreasuryAction,
  useTreasuryCashBoxes,
  useTreasuryCategories,
  useTreasuryRendition,
  useTreasuryRenditions,
} from "@/lib/hooks/useTreasury";
import type {
  AvailableEmployeeAdvance,
  CashExpenseCategory,
  CashRendition,
  TreasuryEmployee,
} from "@/lib/types/domain/treasury";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  DataTableToolbar,
  inSelectionFilter,
  SimpleCell,
  SimpleTable,
  useDataTable,
} from "@/components/data-table";
import {
  EmptyState,
  employeeName,
  Field,
  formatDate,
  formatMoney,
  PanelCard,
  SelectField,
  statusLabels,
  QueryErrorState,
  SubmitButton,
  StatusBadge,
} from "./treasury-ui";
import { ConfirmDialog, FormDialogShell } from "./cash-box-dialogs";

const RENDITION_STATUS_OPTIONS = (
  ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] as const
).map((value) => ({ value, label: statusLabels[value] ?? value }));

export function RenditionsPanel({ isAdmin }: { isAdmin: boolean }) {
  const {
    data: cashBoxes = [],
    isLoading: boxesLoading,
    isError: boxesError,
    error: boxesErrorDetail,
  } = useTreasuryCashBoxes();
  const {
    data: categories = [],
    isError: categoriesError,
    error: categoriesErrorDetail,
  } = useTreasuryCategories();
  const {
    data: renditions = [],
    isPending,
    isFetching,
    error: renditionsError,
    refetch,
  } = useTreasuryRenditions();
  const employeesQuery = useQuery({
    queryKey: ["employees", "treasury-select"],
    queryFn: () => EmployeesService.getAllNoLimit(),
    enabled: isAdmin,
  });
  const employeesResponse = employeesQuery.data;
  const employees = isAdmin
    ? ((employeesResponse?.data ?? []) as TreasuryEmployee[])
    : [];
  const [selectedRenditionId, setSelectedRenditionId] = useState(0);
  const columns = useMemo<ColumnDef<CashRendition>[]>(
    () => [
      {
        accessorKey: "number",
        header: "Número",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setSelectedRenditionId(row.original.id)}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {row.original.number}
          </button>
        ),
      },
      {
        id: "employee",
        header: "Empleado",
        accessorFn: (item) => employeeName(item.employee),
      },
      {
        id: "cashBox",
        header: "Caja",
        accessorFn: (item) => item.cashBox?.name || "—",
      },
      {
        id: "advance",
        header: "Adelanto",
        accessorFn: (item) => item.advancePaymentOrder?.number ?? "Sin adelanto",
      },
      {
        accessorKey: "createdAt",
        header: "Fecha",
        cell: ({ row }) => formatDate(row.original.createdAt),
      },
      {
        id: "totalAmount",
        header: "Total",
        accessorFn: (item) => Number(item.totalAmount),
        cell: ({ row }) => formatMoney(row.original.totalAmount),
        meta: { align: "right" },
      },
      {
        accessorKey: "status",
        header: "Estado",
        filterFn: inSelectionFilter,
        cell: ({ row }) => (
          <StatusBadge status={row.original.status}>
            {statusLabels[row.original.status] ?? row.original.status}
          </StatusBadge>
        ),
        meta: {
          filter: { variant: "select", options: RENDITION_STATUS_OPTIONS },
        },
      },
    ],
    [],
  );
  const { table } = useDataTable({
    data: renditions,
    columns,
    storageKey: "treasury-renditions",
    initialState: { initialSorting: [{ id: "createdAt", desc: true }] },
  });
  const [creating, setCreating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [newCashBoxId, setNewCashBoxId] = useState(0);
  const [newAdvanceId, setNewAdvanceId] = useState(0);
  const [newEmployeeId, setNewEmployeeId] = useState(0);
  const advancesQuery = useQuery({
    queryKey: ["treasury", "cash-boxes", newCashBoxId, "advances"],
    queryFn: () => TreasuryService.getAvailableAdvances(newCashBoxId),
    enabled: newCashBoxId > 0,
  });
  const availableAdvances = (advancesQuery.data ?? []) as AvailableEmployeeAdvance[];
  const selectedAdvance = availableAdvances.find(
    (advance) => advance.id === newAdvanceId,
  );
  const {
    data: rendition,
    isError: renditionError,
    error: renditionErrorDetail,
  } = useTreasuryRendition(selectedRenditionId);
  const newCashBox = cashBoxes.find((box) => box.id === newCashBoxId);
  const availableEmployees = useMemo(
    () => {
      if (!isAdmin && newCashBox?.custodianEmployee) {
        return [newCashBox.custodianEmployee];
      }
      return employees.filter(
        (employee) =>
          employee.status === "ACTIVE" &&
          (!newCashBox || employee.companyId === newCashBox.companyId) &&
          (!newCashBox?.custodianEmployeeId ||
            employee.id === newCashBox.custodianEmployeeId),
      );
    },
    [employees, isAdmin, newCashBox],
  );

  useEffect(() => {
    if (!newCashBoxId) {
      const box = cashBoxes.find((item) => item.status === "OPEN");
      setNewCashBoxId(box?.id ?? 0);
      setNewEmployeeId(box?.custodianEmployeeId ?? 0);
    }
  }, [cashBoxes, newCashBoxId]);
  const createRendition = useTreasuryAction<
    CreateCashRenditionDto,
    CashRendition
  >(TreasuryService.createRendition, "Rendición creada", (created) => {
    setSelectedRenditionId(created.id);
    setCreating(false);
  });
  const addItem = useTreasuryAction<
    { id: number; dto: CreateRenditionItemDto },
    unknown
  >(
    ({ id, dto }) => TreasuryService.addRenditionItem(id, dto),
    "Gasto agregado a la rendición",
  );
  const submitRendition = useTreasuryAction<number, unknown>(
    TreasuryService.submitRendition,
    "Rendición presentada",
  );
  const approveRendition = useTreasuryAction<number, unknown>(
    TreasuryService.approveRendition,
    "Rendición aprobada",
  );
  const rejectRendition = useTreasuryAction<
    { id: number; reason: string },
    unknown
  >(
    ({ id, reason }) => TreasuryService.rejectRendition(id, { reason }),
    "Rendición rechazada",
  );
  const returnBalance = useTreasuryAction<
    { id: number; amount: string; description?: string },
    unknown
  >(
    ({ id, amount, description }) =>
      TreasuryService.returnRenditionBalance(id, { amount, description }),
    "Devolución registrada",
  );

  function createNewRendition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    // Valores tomados del estado: con un adelanto elegido el selector de
    // empleado queda deshabilitado y el navegador no lo envía en el formulario
    createRendition.mutate(
      {
        cashBoxId: newCashBoxId,
        employeeId: selectedAdvance?.payeeEmployeeId ?? newEmployeeId,
        advancePaymentOrderId: newAdvanceId || undefined,
        description: String(values.get("description") ?? "").trim() || undefined,
      },
      {
        onSuccess: () => {
          form.reset();
          setNewAdvanceId(0);
          setNewEmployeeId(newCashBox?.custodianEmployeeId ?? 0);
        },
      },
    );
  }

  function addRenditionItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rendition) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const dto: CreateRenditionItemDto = {
      description: String(values.get("description")).trim(),
      expenseCategoryCode: String(values.get("expenseCategoryCode")),
      amount: String(values.get("amount")),
      expenseDate: String(values.get("expenseDate") ?? "") || undefined,
      receiptNumber: String(values.get("receiptNumber") ?? "").trim() || undefined,
    };
    addItem.mutate(
      { id: rendition.id, dto },
      { onSuccess: () => form.reset() },
    );
  }

  function rejectSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rendition) return;
    const form = event.currentTarget;
    const reason = new FormData(form).get("reason")?.toString().trim();
    if (!reason) return;
    rejectRendition.mutate(
      { id: rendition.id, reason },
      { onSuccess: () => form.reset() },
    );
  }


  function submitReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rendition) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    returnBalance.mutate(
      {
        id: rendition.id,
        amount: String(values.get("amount")),
        description:
          String(values.get("description") ?? "").trim() || undefined,
      },
      { onSuccess: () => form.reset() },
    );
  }

  return (
    <div className="space-y-6">
      <FormDialogShell
        open={creating}
        onOpenChange={setCreating}
        title="Nueva rendición"
        description="Se crea como borrador: después cargás los gastos y la presentás para su aprobación."
      >
          {boxesError && <QueryErrorState error={boxesErrorDetail} />}
          {isAdmin && employeesQuery.isError && (
            <QueryErrorState error={employeesQuery.error} />
          )}
          {boxesLoading && (
            <p className="mb-3 text-sm text-muted-foreground">
              Cargando cajas…
            </p>
          )}
          <form className="grid gap-3" onSubmit={createNewRendition}>
            <SelectField
              id="rendition-box"
              name="cashBoxId"
              label="Caja"
              value={newCashBoxId || ""}
              onChange={(event) => {
                const boxId = Number(event.target.value);
                const box = cashBoxes.find((item) => item.id === boxId);
                setNewCashBoxId(boxId);
                setNewAdvanceId(0);
                setNewEmployeeId(box?.custodianEmployeeId ?? 0);
              }}
              required
            >
              <option value="" disabled>
                Seleccioná una caja abierta
              </option>
              {cashBoxes
                .filter((box) => box.status === "OPEN")
                .map((box) => (
                  <option key={box.id} value={box.id}>
                    {box.name}
                  </option>
                ))}
            </SelectField>
            {advancesQuery.isError && (
              <QueryErrorState error={advancesQuery.error} />
            )}
            <SelectField
              id="rendition-advance"
              name="advancePaymentOrderId"
              label="Origen de fondos"
              value={newAdvanceId || ""}
              onChange={(event) => {
                const advanceId = Number(event.target.value);
                const advance = availableAdvances.find(
                  (item) => item.id === advanceId,
                );
                setNewAdvanceId(advanceId);
                setNewEmployeeId(advance?.payeeEmployeeId ?? 0);
              }}
              required={false}
            >
              <option value="">Gasto desde caja / sin adelanto</option>
              {availableAdvances.map((advance) => (
                <option key={advance.id} value={advance.id}>
                  {advance.number} · {advance.payeeName} · disponible{" "}
                  {formatMoney(advance.advanceReconciliation.availableAmount)}
                </option>
              ))}
            </SelectField>
            <SelectField
              key={newCashBoxId}
              id="rendition-employee"
              name="employeeId"
              label="Empleado"
              value={
                selectedAdvance?.payeeEmployeeId ?? (newEmployeeId || "")
              }
              onChange={(event) => setNewEmployeeId(Number(event.target.value))}
              disabled={Boolean(selectedAdvance)}
              required
            >
              <option value="" disabled>
                Seleccioná un empleado activo
              </option>
              {availableEmployees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.person.lastName}, {employee.person.firstName}
                </option>
              ))}
            </SelectField>
            <Field label="Descripción (opcional)" htmlFor="rendition-description">
              <Input
                id="rendition-description"
                name="description"
                maxLength={191}
              />
            </Field>
            <SubmitButton
              disabled={
                createRendition.isPending ||
                boxesLoading ||
                boxesError ||
                !newCashBoxId ||
                availableEmployees.length === 0 ||
                advancesQuery.isLoading ||
                advancesQuery.isError ||
                (isAdmin &&
                  (employeesQuery.isLoading || employeesQuery.isError))
              }
            >
              <Plus className="mr-2 size-4" />
              Crear borrador
            </SubmitButton>
          </form>
      </FormDialogShell>

        <PanelCard
          title="Rendiciones"
          actions={
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="mr-1.5 size-4" />
              Nueva rendición
            </Button>
          }
          description={
            isAdmin
              ? "Seleccioná una rendición para ver gastos y revisar su estado."
              : "Rendiciones de las cajas que tenés asignadas."
          }
        >
          <DataTable
            table={table}
            isLoading={isPending}
            isFetching={isFetching}
            error={renditionsError}
            onRetry={() => refetch()}
            onRowClick={(item) => setSelectedRenditionId(item.id)}
            rowClassName={(row) =>
              selectedRenditionId === row.original.id ? "bg-primary/5" : undefined
            }
            emptyMessage="No hay rendiciones registradas."
            toolbar={
              <DataTableToolbar
                table={table}
                searchPlaceholder="Buscar por número, empleado o caja..."
              />
            }
          />
        </PanelCard>

      {selectedRenditionId > 0 && (
      <PanelCard
        title={rendition ? `Rendición ${rendition.number}` : "Detalle de rendición"}
        description={
          rendition
            ? `${employeeName(rendition.employee)} · ${rendition.cashBox?.name ?? "Caja"}`
            : "El detalle y las acciones estarán disponibles al seleccionar una rendición."
        }
      >
        {renditionError ? (
          <QueryErrorState error={renditionErrorDetail} />
        ) : !rendition ? (
          <EmptyState>Seleccioná una rendición de la lista.</EmptyState>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatMoney(
                    rendition.status === "DRAFT"
                      ? rendition.items?.reduce(
                          (sum, item) => sum + Number(item.amount || 0),
                          0,
                        )
                      : rendition.totalAmount,
                  )}
                </p>
                <div className="mt-1">
                  <StatusBadge status={rendition.status}>
                    {statusLabels[rendition.status] ?? rendition.status}
                  </StatusBadge>
                </div>
                {rendition.rejectionReason && (
                  <p className="mt-2 text-sm text-destructive">
                    Motivo del rechazo: {rendition.rejectionReason}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {rendition.status === "DRAFT" && (
                  <Button
                    type="button"
                    onClick={() => submitRendition.mutate(rendition.id)}
                    disabled={
                      submitRendition.isPending ||
                      !rendition.items?.length
                    }
                  >
                    <Send className="mr-2 size-4" />
                    Presentar
                  </Button>
                )}
                {isAdmin && rendition.status === "SUBMITTED" && (
                  <>
                    <Button
                      type="button"
                      onClick={() => setApproving(true)}
                      disabled={approveRendition.isPending}
                    >
                      <Check className="mr-2 size-4" />
                      Aprobar
                    </Button>
                    <form
                      className="flex gap-2"
                      onSubmit={rejectSelected}
                    >
                      <Input
                        name="reason"
                        placeholder="Motivo de rechazo"
                        maxLength={191}
                        required
                      />
                      <Button
                        type="submit"
                        variant="destructive"
                        disabled={rejectRendition.isPending}
                      >
                        <X className="mr-1 size-4" />
                        Rechazar
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </div>

            {rendition.advancePaymentOrder &&
              rendition.advanceReconciliation && (
                <div className="rounded-lg border bg-muted/20 p-4 text-sm">
                  <p className="font-medium">
                    Adelanto {rendition.advancePaymentOrder.number}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <p>
                      Adelanto{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.advanceAmount,
                        )}
                      </span>
                    </p>
                    <p>
                      Gastos aprobados{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.expensesAmount,
                        )}
                      </span>
                    </p>
                    <p>
                      Devuelto{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.returnedAmount,
                        )}
                      </span>
                    </p>
                    <p>
                      Pendiente{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.remainingAmount,
                        )}
                      </span>
                    </p>
                    <p>
                      Reservado en rendiciones presentadas{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.reservedAmount,
                        )}
                      </span>
                    </p>
                    <p>
                      Disponible para nuevos gastos{" "}
                      <span className="font-medium">
                        {formatMoney(
                          rendition.advanceReconciliation.availableAmount,
                        )}
                      </span>
                    </p>
                  </div>
                </div>
              )}

            {rendition.returnMovements?.length ? (
              <div className="rounded-lg border bg-muted/20 p-4 text-sm">
                <p className="font-medium">Devolución registrada</p>
                <div className="mt-2 space-y-1">
                  {rendition.returnMovements.map((movement) => (
                    <p
                      key={movement.id}
                      className="text-muted-foreground"
                    >
                      {formatMoney(movement.amount)} ·{" "}
                      {formatDate(movement.movementDate)} · comprobante{" "}
                      {movement.receiptNumber || "pendiente"} ·{" "}
                      {movement.createdBy?.username ?? "—"}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}

            {rendition.status === "APPROVED" &&
            rendition.advancePaymentOrder &&
            Number(rendition.advanceReconciliation?.availableAmount ?? 0) > 0 ? (
              <form
                className="grid gap-3 rounded-lg border bg-muted/20 p-4 md:grid-cols-[1fr_2fr_auto]"
                onSubmit={submitReturn}
              >
                <Field label="Saldo devuelto" htmlFor="rendition-return-amount">
                  <Input
                    id="rendition-return-amount"
                    name="amount"
                    type="number"
                    min="0.01"
                    max={rendition.advanceReconciliation?.availableAmount}
                    step="0.01"
                    required
                  />
                </Field>
                <Field
                  label="Descripción (opcional)"
                  htmlFor="rendition-return-description"
                >
                  <Input
                    id="rendition-return-description"
                    name="description"
                    maxLength={191}
                  />
                </Field>
                <div className="flex items-end">
                  <SubmitButton disabled={returnBalance.isPending}>
                    Registrar devolución
                  </SubmitButton>
                </div>
              </form>
            ) : null}

            {rendition.items?.length ? (
              <SimpleTable
                headers={[
                  "Fecha",
                  "Detalle",
                  "Categoría",
                  "Comprobante",
                  { label: "Importe", align: "right" },
                ]}
              >
                {rendition.items.map((item) => (
                  <tr key={item.id}>
                    <SimpleCell>{formatDate(item.expenseDate)}</SimpleCell>
                    <SimpleCell>{item.description}</SimpleCell>
                    <SimpleCell>
                      {item.expenseCategory?.name ?? item.expenseCategoryCode ?? "—"}
                    </SimpleCell>
                    <SimpleCell>
                      {item.receiptNumber ||
                        item.movements?.[0]?.receiptNumber ||
                        "—"}
                    </SimpleCell>
                    <SimpleCell align="right">{formatMoney(item.amount)}</SimpleCell>
                  </tr>
                ))}
              </SimpleTable>
            ) : (
              <EmptyState>Esta rendición todavía no tiene gastos.</EmptyState>
            )}

            {rendition.status === "DRAFT" && (
              <div className="rounded-lg border bg-muted/20 p-4">
                {categoriesError && (
                  <QueryErrorState error={categoriesErrorDetail} />
                )}
                <h3 className="mb-3 flex items-center gap-2 font-medium">
                  <ClipboardList className="size-4" />
                  Agregar gasto
                </h3>
                <form
                  className="grid gap-3 md:grid-cols-2 xl:grid-cols-5"
                  onSubmit={addRenditionItem}
                >
                  <Field label="Descripción" htmlFor="rendition-item-description">
                    <Input
                      id="rendition-item-description"
                      name="description"
                      maxLength={191}
                      required
                    />
                  </Field>
                  <SelectField
                    id="rendition-item-category"
                    name="expenseCategoryCode"
                    label="Categoría"
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>
                      Seleccioná categoría
                    </option>
                    {categories.map((category: CashExpenseCategory) => (
                      <option key={category.code} value={category.code}>
                        {category.name}
                      </option>
                    ))}
                  </SelectField>
                  <Field label="Importe" htmlFor="rendition-item-amount">
                    <Input
                      id="rendition-item-amount"
                      name="amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </Field>
                  <Field label="Fecha del gasto" htmlFor="rendition-item-date">
                    <Input
                      id="rendition-item-date"
                      name="expenseDate"
                      type="date"
                    />
                  </Field>
                  <Field label="N.º de comprobante" htmlFor="rendition-item-receipt">
                    <Input
                      id="rendition-item-receipt"
                      name="receiptNumber"
                      maxLength={191}
                    />
                  </Field>
                  <div className="md:col-span-2 xl:col-span-5">
                    <SubmitButton disabled={addItem.isPending}>
                      <Plus className="mr-2 size-4" />
                      Agregar gasto
                    </SubmitButton>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </PanelCard>
      )}

      <ConfirmDialog
        open={approving && !!rendition}
        onOpenChange={setApproving}
        title={`Aprobar ${rendition?.number ?? "rendición"}`}
        description={
          rendition &&
          (rendition.advancePaymentOrder
            ? `Los gastos se concilian contra el adelanto ${rendition.advancePaymentOrder.number}; no vuelven a descontarse de la caja.`
            : `Es un reembolso: sale ${formatMoney(rendition.totalAmount)} de la caja y se emite el recibo de egreso.`)
        }
        confirmLabel="Aprobar"
        pending={approveRendition.isPending}
        onConfirm={() =>
          rendition &&
          approveRendition.mutate(rendition.id, {
            onSuccess: () => setApproving(false),
          })
        }
      />
    </div>
  );
}