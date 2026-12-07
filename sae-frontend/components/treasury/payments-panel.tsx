"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, CheckCircle2, Plus } from "lucide-react";
import { ConfirmDialog, FormDialogShell, ReverseDialog } from "./cash-box-dialogs";
import { CompaniesService } from "@/lib/api/companies/companies.service";
import { EmployeesService } from "@/lib/api/employees/employees.service";
import {
  TreasuryService,
  type CreatePaymentOrderDto,
} from "@/lib/api/treasury/treasury.service";
import { useTreasuryAction, useTreasuryCashBoxes, useTreasuryCategories, useTreasuryPaymentOrders } from "@/lib/hooks/useTreasury";
import type {
  CashExpenseCategory,
  PaymentOrder,
  TreasuryCompany,
  TreasuryEmployee,
} from "@/lib/types/domain/treasury";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  companyName,
  DataCell,
  DataTable,
  EmptyState,
  Field,
  formatDate,
  formatMoney,
  PanelCard,
  purposeLabels,
  QueryErrorState,
  SelectField,
  statusLabels,
  SubmitButton,
  StatusBadge,
} from "./treasury-ui";

export function PaymentsPanel() {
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
    data: orders = [],
    isLoading,
    isError: ordersError,
    error: ordersErrorDetail,
  } = useTreasuryPaymentOrders();
  const companiesQuery = useQuery({
    queryKey: ["companies", "treasury-select"],
    queryFn: () => CompaniesService.getAllNoLimit(),
  });
  const employeesQuery = useQuery({
    queryKey: ["employees", "treasury-select"],
    queryFn: () => EmployeesService.getAllNoLimit(),
  });
  const companiesResponse = companiesQuery.data;
  const employeesResponse = employeesQuery.data;
  const companies = (companiesResponse?.data ?? []) as TreasuryCompany[];
  const employees = (employeesResponse?.data ?? []) as TreasuryEmployee[];
  const openBoxes = cashBoxes.filter((box) => box.status === "OPEN");
  const [selectedBoxId, setSelectedBoxId] = useState<number>(0);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<PaymentOrder | null>(null);
  const [reversing, setReversing] = useState<PaymentOrder | null>(null);
  const [cancelling, setCancelling] = useState<PaymentOrder | null>(null);
  const [purposeFilter, setPurposeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [purpose, setPurpose] =
    useState<CreatePaymentOrderDto["purpose"]>("EXPENSE");
  const [payeeType, setPayeeType] = useState<"COMPANY" | "EMPLOYEE">(
    "EMPLOYEE",
  );
  const selectedBox =
    openBoxes.find((box) => box.id === selectedBoxId) ?? openBoxes[0];
  // Un sueldo se puede pagar a un empleado dado de baja (liquidación final).
  const visibleEmployees = useMemo(
    () =>
      employees.filter(
        (employee) =>
          (employee.status === "ACTIVE" ||
            (purpose === "SALARY" && employee.status === "TERMINATED")) &&
          (!selectedBox || employee.companyId === selectedBox.companyId),
      ),
    [employees, selectedBox, purpose],
  );
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          (!purposeFilter || (order.purpose ?? "OTHER") === purposeFilter) &&
          (!statusFilter || order.status === statusFilter),
      ),
    [orders, purposeFilter, statusFilter],
  );
  const isEmployeePurpose = (value: CreatePaymentOrderDto["purpose"]) =>
    value === "EMPLOYEE_ADVANCE" || value === "SALARY" || value === "SALARY_ADVANCE";

  const createOrder = useTreasuryAction<CreatePaymentOrderDto, PaymentOrder>(
    TreasuryService.createPaymentOrder,
    "Orden de pago creada",
  );
  const payOrder = useTreasuryAction<number, unknown>(
    TreasuryService.payPaymentOrder,
    "Pago registrado",
  );
  const reverseOrder = useTreasuryAction<
    { id: number; reason: string },
    unknown
  >(
    ({ id, reason }) =>
      TreasuryService.reversePaymentOrder(id, { reason }),
    "Pago reversado y devolución registrada",
  );
  const cancelOrder = useTreasuryAction<
    { id: number; reason: string },
    unknown
  >(
    ({ id, reason }) => TreasuryService.cancelPaymentOrder(id, { reason }),
    "Orden anulada",
  );

  function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBox) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const dto: CreatePaymentOrderDto = {
      cashBoxId: selectedBox.id,
      companyId: selectedBox.companyId,
      payeeCompanyId:
        payeeType === "COMPANY" ? Number(values.get("payeeCompanyId")) : undefined,
      payeeEmployeeId:
        payeeType === "EMPLOYEE"
          ? Number(values.get("payeeEmployeeId"))
          : undefined,
      amount: String(values.get("amount")),
      purpose,
      expenseCategoryCode:
        purpose === "EXPENSE"
          ? String(values.get("expenseCategoryCode")) || undefined
          : undefined,
      concept: String(values.get("concept")).trim(),
    };
    createOrder.mutate(dto, {
      onSuccess: () => {
        form.reset();
        setCreating(false);
      },
    });
  }

  return (
    <>
      <FormDialogShell
        open={creating}
        onOpenChange={setCreating}
        title="Nueva orden de pago"
        description="La orden queda pendiente: el dinero sale de la caja recién al confirmar el pago, y debe haber saldo."
        className="sm:max-w-2xl"
      >
        {boxesError && <QueryErrorState error={boxesErrorDetail} />}
        {companiesQuery.isError && (
          <QueryErrorState error={companiesQuery.error} />
        )}
        {employeesQuery.isError && (
          <QueryErrorState error={employeesQuery.error} />
        )}
        {categoriesError && <QueryErrorState error={categoriesErrorDetail} />}
        {boxesLoading ? (
          <p className="text-sm text-muted-foreground">Cargando cajas…</p>
        ) : openBoxes.length === 0 ? (
          <EmptyState>Necesitás una caja abierta para emitir órdenes de pago.</EmptyState>
        ) : (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={submitOrder}
          >
            <SelectField
              id="payment-cashbox"
              label="Caja"
              value={selectedBox?.id ?? ""}
              onChange={(event) => setSelectedBoxId(Number(event.target.value))}
              required
            >
              {openBoxes.map((box) => (
                <option key={box.id} value={box.id}>
                  {box.name} · saldo {formatMoney(box.currentBalance)}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="payment-purpose"
              label="Tipo de pago"
              value={purpose}
              onChange={(event) => {
                const nextPurpose =
                  event.target.value as CreatePaymentOrderDto["purpose"];
                setPurpose(nextPurpose);
                if (isEmployeePurpose(nextPurpose)) {
                  setPayeeType("EMPLOYEE");
                }
              }}
              required
            >
              <option value="EXPENSE">Gasto</option>
              <option value="SALARY">Sueldo</option>
              <option value="SALARY_ADVANCE">Adelanto de sueldo</option>
              <option value="EMPLOYEE_ADVANCE">Fondos a rendir</option>
              <option value="OTHER">Otros</option>
            </SelectField>
            <SelectField
              id="payment-payee-type"
              label="Destinatario"
              value={payeeType}
              onChange={(event) =>
                setPayeeType(event.target.value as "COMPANY" | "EMPLOYEE")
              }
              disabled={isEmployeePurpose(purpose)}
              required
            >
              <option value="EMPLOYEE">Empleado</option>
              <option value="COMPANY">Empresa</option>
            </SelectField>
            {payeeType === "EMPLOYEE" ? (
              <SelectField
                id="payment-employee"
                name="payeeEmployeeId"
                label="Empleado"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Seleccioná un empleado
                </option>
                {visibleEmployees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.person.lastName}, {employee.person.firstName}
                    {employee.status === "TERMINATED" ? " (baja)" : ""}
                  </option>
                ))}
              </SelectField>
            ) : (
              <SelectField
                id="payment-company"
                name="payeeCompanyId"
                label="Empresa destinataria"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Seleccioná una empresa
                </option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.businessName || company.name}
                  </option>
                ))}
              </SelectField>
            )}
            <Field label="Importe" htmlFor="payment-amount">
              <Input
                id="payment-amount"
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </Field>
            {(purpose === "SALARY" || purpose === "SALARY_ADVANCE") && (
              <p className="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800 sm:col-span-2">
                Al pagarse, se debita en la cuenta corriente del empleado como{" "}
                {purpose === "SALARY" ? "«Pago / Efectivo»" : "«Adelanto / Efectivo»"}.
              </p>
            )}
            {purpose === "EXPENSE" && (
              <SelectField
                id="payment-category"
                name="expenseCategoryCode"
                label="Categoría de gasto"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Seleccioná una categoría
                </option>
                {categories.map((category: CashExpenseCategory) => (
                  <option key={category.code} value={category.code}>
                    {category.name}
                  </option>
                ))}
              </SelectField>
            )}
            <Field label="Concepto" htmlFor="payment-concept" className="sm:col-span-2">
              <Input
                id="payment-concept"
                name="concept"
                maxLength={191}
                required
              />
            </Field>
            <div className="flex items-end justify-end sm:col-span-2">
              <SubmitButton
                disabled={
                  createOrder.isPending ||
                  boxesError ||
                  companiesQuery.isLoading ||
                  companiesQuery.isError ||
                  employeesQuery.isLoading ||
                  employeesQuery.isError ||
                  (purpose === "EXPENSE" && categoriesError)
                }
              >
                <Banknote className="mr-2 size-4" />
                Crear orden
              </SubmitButton>
            </div>
          </form>
        )}
      </FormDialogShell>

      <PanelCard
        title="Órdenes de pago"
        description="Las órdenes pendientes todavía no afectan el saldo de caja."
        actions={
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="mr-1.5 size-4" />
            Nueva orden de pago
          </Button>
        }
      >
        {orders.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              aria-label="Filtrar por tipo"
              className="h-8 rounded-md border bg-background px-2 text-sm"
              value={purposeFilter}
              onChange={(e) => setPurposeFilter(e.target.value)}
            >
              <option value="">Todos los tipos</option>
              {Object.entries(purposeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por estado"
              className="h-8 rounded-md border bg-background px-2 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Todos los estados</option>
              {(["PENDING", "PAID", "REVERSED", "CANCELLED"] as const).map((value) => (
                <option key={value} value={value}>
                  {statusLabels[value]}
                </option>
              ))}
            </select>
            {(purposeFilter || statusFilter) && (
              <span className="self-center text-xs text-muted-foreground">
                {filteredOrders.length} de {orders.length}
              </span>
            )}
          </div>
        )}
        {ordersError ? (
          <QueryErrorState error={ordersErrorDetail} />
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando órdenes…</p>
        ) : orders.length === 0 ? (
          <EmptyState>No hay órdenes de pago registradas.</EmptyState>
        ) : filteredOrders.length === 0 ? (
          <EmptyState>Ninguna orden coincide con los filtros.</EmptyState>
        ) : (
          <DataTable
            headers={[
              "Número",
              "Fecha",
              "Destinatario",
              "Empresa emisora",
              "Tipo",
              "Importe",
              "Estado",
              "Conciliación",
              "Acción",
            ]}
          >
            {filteredOrders.map((order) => (
              <tr key={order.id}>
                <DataCell>
                  <span className="font-medium">{order.number}</span>
                  <p className="text-xs text-muted-foreground">
                    {order.concept || "—"}
                  </p>
                </DataCell>
                <DataCell>{formatDate(order.issueDate)}</DataCell>
                <DataCell>{order.payeeName || "—"}</DataCell>
                <DataCell>{companyName(order.company)}</DataCell>
                <DataCell>
                  {purposeLabels[order.purpose ?? "OTHER"]}
                  {order.payrollLineId != null && (
                    <p className="text-xs text-muted-foreground">Liquidación</p>
                  )}
                </DataCell>
                <DataCell className="text-right font-medium tabular-nums">
                  {formatMoney(order.amount)}
                </DataCell>
                <DataCell>
                  <StatusBadge status={order.status}>
                    {statusLabels[order.status] ?? order.status}
                  </StatusBadge>
                </DataCell>
                <DataCell>
                  {order.advanceReconciliation ? (
                    <>
                      <p>
                        {formatMoney(order.advanceReconciliation.reconciledAmount)}{" "}
                        / {formatMoney(order.advanceReconciliation.advanceAmount)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Pendiente{" "}
                        {formatMoney(order.advanceReconciliation.remainingAmount)}
                      </p>
                      {Number(order.advanceReconciliation.reservedAmount) > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Presentado{" "}
                          {formatMoney(order.advanceReconciliation.reservedAmount)}
                        </p>
                      )}
                    </>
                  ) : (
                    "—"
                  )}
                </DataCell>
                <DataCell>
                  {order.status === "PENDING" && (
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setPaying(order)}
                        disabled={payOrder.isPending}
                      >
                        <CheckCircle2 className="mr-1 size-4" />
                        Pagar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setCancelling(order)}
                        disabled={cancelOrder.isPending}
                      >
                        Anular
                      </Button>
                    </div>
                  )}
                  {order.status === "PAID" && (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">
                        {formatDate(order.paymentDate)}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setReversing(order)}
                        disabled={reverseOrder.isPending}
                      >
                        Registrar devolución
                      </Button>
                    </div>
                  )}
                  {order.status === "CANCELLED" && (
                    <p className="max-w-48 text-xs text-muted-foreground">
                      Anulada {formatDate(order.reversedAt)}: {order.reversalReason}
                    </p>
                  )}
                  {order.status === "REVERSED" && (
                    <p className="max-w-48 text-xs text-muted-foreground">
                      Reversado {formatDate(order.reversedAt)}:{" "}
                      {order.reversalReason}
                    </p>
                  )}
                </DataCell>
              </tr>
            ))}
          </DataTable>
        )}
      </PanelCard>

      <ConfirmDialog
        open={paying !== null}
        onOpenChange={(open) => !open && setPaying(null)}
        title="Confirmar pago"
        description={
          paying && (
            <>
              Sale <strong>{formatMoney(paying.amount)}</strong> de la caja para{" "}
              <strong>{paying.payeeName}</strong> ({paying.number}). Se emite el
              recibo de egreso.
            </>
          )
        }
        confirmLabel="Pagar"
        pending={payOrder.isPending}
        onConfirm={() =>
          paying &&
          payOrder.mutate(paying.id, { onSuccess: () => setPaying(null) })
        }
      />
      <ReverseDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Anular orden de pago"
        confirmLabel="Anular orden"
        description={
          cancelling
            ? `La orden ${cancelling.number} por ${formatMoney(cancelling.amount)} queda anulada. No se movió dinero, así que no afecta la caja.`
            : ""
        }
        pending={cancelOrder.isPending}
        onConfirm={(reason) =>
          cancelling &&
          cancelOrder.mutate(
            { id: cancelling.id, reason },
            { onSuccess: () => setCancelling(null) },
          )
        }
      />
      <ReverseDialog
        open={reversing !== null}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Registrar devolución"
        description={
          reversing
            ? `Confirmá que ${formatMoney(reversing.amount)} volvieron a la caja: se registra el ingreso y el pago ${reversing.number} queda reversado.`
            : ""
        }
        pending={reverseOrder.isPending}
        onConfirm={(reason) =>
          reversing &&
          reverseOrder.mutate(
            { id: reversing.id, reason },
            { onSuccess: () => setReversing(null) },
          )
        }
      />
    </>
  );
}
