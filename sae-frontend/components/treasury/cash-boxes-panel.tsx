"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  LockKeyhole,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TreasuryService,
  type ReverseDto,
} from "@/lib/api/treasury/treasury.service";
import {
  useTreasuryAction,
  useTreasuryCashBoxes,
  useTreasuryCategories,
  useTreasuryMovements,
} from "@/lib/hooks/useTreasury";
import type { CashBox, CashMovement } from "@/lib/types/domain/treasury";
import { cn } from "@/lib/utils";
import {
  CloseCashBoxDialog,
  ExportMovementsDialog,
  MovementDialog,
  ReceiptPreviewDialog,
  ReverseDialog,
  type ManualMovementType,
} from "./cash-box-dialogs";
import {
  companyName,
  employeeName,
  EmptyState,
  formatDate,
  formatMoney,
  movementLabels,
  purposeLabels,
  QueryErrorState,
  StatusBadge,
} from "./treasury-ui";

type MovementFilter = "all" | "INCOME" | "EXPENSE" | "TRANSFER" | "ADJUSTMENT";

const movementFilters: Array<{ value: MovementFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "INCOME", label: "Ingresos" },
  { value: "EXPENSE", label: "Egresos" },
  { value: "TRANSFER", label: "Transferencias" },
  { value: "ADJUSTMENT", label: "Ajustes" },
];

/** Signo con el que el movimiento afecta el saldo */
function signedAmount(movement: CashMovement) {
  const amount = Number(movement.amount);
  return movement.type === "EXPENSE" || movement.type === "TRANSFER_OUT"
    ? -Math.abs(amount)
    : movement.type === "ADJUSTMENT"
      ? amount
      : Math.abs(amount);
}

function hasReceipt(movement: CashMovement) {
  return (
    !!movement.receiptNumber &&
    !movement.cashTransferId &&
    ["INCOME", "EXPENSE", "ADJUSTMENT"].includes(movement.type)
  );
}

function responsibleOf(box: CashBox) {
  if (box.custodianEmployee) return employeeName(box.custodianEmployee);
  if (box.responsibleUser)
    return box.responsibleUser.name || box.responsibleUser.username;
  return box.responsibleName || null;
}

export function CashBoxesPanel({
  isAdmin,
  selectedBoxId,
  onSelectBox,
  onCreateBox,
}: {
  isAdmin: boolean;
  selectedBoxId: number;
  onSelectBox: (id: number) => void;
  onCreateBox: () => void;
}) {
  const {
    data: cashBoxes = [],
    isLoading: boxesLoading,
    isError: boxesError,
    error: boxesErrorDetail,
  } = useTreasuryCashBoxes();
  const [showClosed, setShowClosed] = useState(false);
  const [boxSearch, setBoxSearch] = useState("");

  const selectedBox = cashBoxes.find((box) => box.id === selectedBoxId);

  // Seleccionar la primera caja abierta al entrar
  useEffect(() => {
    if (!selectedBox && cashBoxes.length > 0) {
      onSelectBox(
        cashBoxes.find((box) => box.status === "OPEN")?.id ?? cashBoxes[0].id,
      );
    }
  }, [cashBoxes, selectedBox, onSelectBox]);

  const closedCount = cashBoxes.filter((box) => box.status === "CLOSED").length;
  const visibleBoxes = useMemo(() => {
    const term = boxSearch.trim().toLowerCase();
    return cashBoxes
      .filter((box) => showClosed || box.status === "OPEN" || box.id === selectedBoxId)
      .filter(
        (box) =>
          !term ||
          [box.name, companyName(box.company), responsibleOf(box) ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(term),
      )
      .sort(
        (a, b) =>
          Number(a.status === "CLOSED") - Number(b.status === "CLOSED") ||
          Number(a.type !== "MAIN") - Number(b.type !== "MAIN") ||
          a.name.localeCompare(b.name),
      );
  }, [cashBoxes, showClosed, boxSearch, selectedBoxId]);

  if (boxesError) return <QueryErrorState error={boxesErrorDetail} />;

  if (!boxesLoading && cashBoxes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
        <div className="rounded-full bg-muted p-3">
          <Wallet className="size-6 text-muted-foreground" />
        </div>
        <div>
          <p className="font-medium">Todavía no hay cajas</p>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? "Creá la primera caja para empezar a registrar ingresos y egresos."
              : "No tenés cajas asignadas. Pedile a un administrador que te asigne una."}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={onCreateBox}>
            <Plus className="mr-2 size-4" />
            Nueva caja
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      {/* Lista de cajas */}
      <aside className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={boxSearch}
            onChange={(e) => setBoxSearch(e.target.value)}
            placeholder="Buscar caja…"
            className="h-9 pl-8"
            aria-label="Buscar caja"
          />
        </div>
        <div className="space-y-2">
          {boxesLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-lg" />
              ))
            : visibleBoxes.map((box) => (
                <button
                  type="button"
                  key={box.id}
                  onClick={() => onSelectBox(box.id)}
                  aria-current={selectedBoxId === box.id ? "true" : undefined}
                  className={cn(
                    "w-full rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/40",
                    selectedBoxId === box.id && "border-primary ring-1 ring-primary",
                    box.status === "CLOSED" && "opacity-70",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">{box.name}</span>
                    {box.status === "CLOSED" ? (
                      <StatusBadge status="CLOSED">Cerrada</StatusBadge>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {box.type === "MAIN" ? "Principal" : "Secundaria"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatMoney(box.currentBalance)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[companyName(box.company), responsibleOf(box)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </button>
              ))}
          {!boxesLoading && visibleBoxes.length === 0 && (
            <p className="px-1 text-sm text-muted-foreground">
              Ninguna caja coincide con la búsqueda.
            </p>
          )}
        </div>
        {closedCount > 0 && (
          <button
            type="button"
            className="px-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => setShowClosed((v) => !v)}
          >
            {showClosed
              ? "Ocultar cajas cerradas"
              : `Mostrar cajas cerradas (${closedCount})`}
          </button>
        )}
      </aside>

      {/* Detalle */}
      {selectedBox ? (
        <CashBoxDetail key={selectedBox.id} box={selectedBox} isAdmin={isAdmin} />
      ) : (
        <Skeleton className="h-96 w-full rounded-xl" />
      )}
    </div>
  );
}

function CashBoxDetail({ box, isAdmin }: { box: CashBox; isAdmin: boolean }) {
  const {
    data: movements = [],
    isLoading,
    isError,
    error,
  } = useTreasuryMovements(box.id);
  const { data: categories = [] } = useTreasuryCategories();
  const categoryName = useMemo(
    () => new Map(categories.map((c) => [c.code, c.name])),
    [categories],
  );
  const [movementType, setMovementType] = useState<ManualMovementType | null>(null);
  const [closing, setClosing] = useState(false);
  const [reversing, setReversing] = useState<CashMovement | null>(null);
  const [preview, setPreview] = useState<CashMovement | null>(null);
  const [filter, setFilter] = useState<MovementFilter>("all");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const reverseMovement = useTreasuryAction<{ id: number; dto: ReverseDto }, unknown>(
    ({ id, dto }) => TreasuryService.reverseMovement(id, dto),
    "Movimiento reversado",
  );
  const downloadReceipts = useMutation({
    mutationFn: (ids: number[]) => TreasuryService.downloadMovementReceipts(ids),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "No se pudieron descargar los recibos"),
  });
  const downloadReceipt = useMutation({
    mutationFn: ({ id, number }: { id: number; number: string }) =>
      TreasuryService.downloadMovementReceipt(id, number),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "No se pudo descargar el recibo"),
  });

  const isOpen = box.status === "OPEN";
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (filter === "TRANSFER" && !m.type.startsWith("TRANSFER")) return false;
      if (filter !== "all" && filter !== "TRANSFER" && m.type !== filter) return false;
      if (!term) return true;
      return [
        m.description,
        m.counterpartyName,
        m.receiptNumber,
        m.paymentOrder?.number,
        m.cashTransfer?.number,
        m.createdBy?.username,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [movements, filter, search]);

  // Selección para descargar recibos: sólo movimientos con recibo
  const selectable = useMemo(() => visible.filter(hasReceipt), [visible]);
  const selectedIds = useMemo(
    () => movements.filter((m) => selected.has(m.id)).map((m) => m.id),
    [movements, selected],
  );
  const allSelected =
    selectable.length > 0 && selectable.every((m) => selected.has(m.id));
  const someSelected = selectable.some((m) => selected.has(m.id));
  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const m of selectable) {
        if (allSelected) next.delete(m.id);
        else next.add(m.id);
      }
      return next;
    });

  const totals = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const m of visible) {
      const value = signedAmount(m);
      if (value >= 0) incoming += value;
      else outgoing -= value;
    }
    return { incoming, outgoing };
  }, [visible]);

  const responsible = responsibleOf(box);

  return (
    <section className="min-w-0 space-y-4">
      {/* Encabezado de la caja */}
      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold">{box.name}</h2>
              <StatusBadge status={box.status}>
                {isOpen ? "Abierta" : "Cerrada"}
              </StatusBadge>
              <StatusBadge tone="info">
                {box.type === "MAIN" ? "Principal" : "Secundaria"}
              </StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                companyName(box.company),
                responsible && `A cargo de ${responsible}`,
                box.openedAt && `Abierta el ${formatDate(box.openedAt)}`,
                box.closedAt && `Cerrada el ${formatDate(box.closedAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {box.description && (
              <p className="text-sm text-muted-foreground">{box.description}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Saldo</p>
            <p className="text-3xl font-semibold tabular-nums tracking-tight">
              {formatMoney(box.currentBalance)}
            </p>
            <p className="text-xs text-muted-foreground">
              Inicial {formatMoney(box.initialBalance)}
            </p>
          </div>
        </div>
        {isOpen && (
          <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            <Button size="sm" onClick={() => setMovementType("INCOME")}>
              <ArrowDownLeft className="mr-1.5 size-4" />
              Ingreso
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMovementType("EXPENSE")}>
              <ArrowUpRight className="mr-1.5 size-4" />
              Egreso
            </Button>
            {isAdmin && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setMovementType("ADJUSTMENT")}
                >
                  <SlidersHorizontal className="mr-1.5 size-4" />
                  Ajuste
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive hover:text-destructive"
                  onClick={() => setClosing(true)}
                >
                  <LockKeyhole className="mr-1.5 size-4" />
                  Cerrar caja
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Movimientos */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <h3 className="mr-auto flex items-center gap-2 text-sm font-semibold">
            Movimientos
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs font-normal"
              onClick={() => setExporting(true)}
              disabled={movements.length === 0}
            >
              <FileSpreadsheet className="mr-1 size-3.5 text-emerald-700" />
              Exportar Excel
            </Button>
          </h3>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Filtrar movimientos">
            {movementFilters.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                  filter === f.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Concepto, persona, recibo…"
              className="h-8 pl-8 text-sm"
              aria-label="Buscar movimiento"
            />
          </div>
        </div>

        {isError ? (
          <div className="p-4">
            <QueryErrorState error={error} />
          </div>
        ) : isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : movements.length === 0 ? (
          <div className="p-4">
            <EmptyState>
              Esta caja todavía no tiene movimientos.
              {isOpen && " Registrá un ingreso o un egreso para empezar."}
            </EmptyState>
          </div>
        ) : (
          <>
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b bg-primary/5 px-3 py-2 text-sm">
                <span className="font-medium">
                  {selectedIds.length} recibo{selectedIds.length === 1 ? "" : "s"} seleccionado
                  {selectedIds.length === 1 ? "" : "s"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="h-7"
                  disabled={downloadReceipts.isPending || selectedIds.length > 100}
                  onClick={() => downloadReceipts.mutate(selectedIds)}
                >
                  {downloadReceipts.isPending ? (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  ) : (
                    <Download className="mr-1.5 size-3.5" />
                  )}
                  Descargar en un PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  onClick={() => setSelected(new Set())}
                >
                  Quitar selección
                </Button>
                {selectedIds.length > 100 && (
                  <span className="text-xs text-destructive">Máximo 100 por descarga.</span>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-9 py-2 pl-3 pr-0">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary align-middle"
                        aria-label="Seleccionar todos los recibos visibles"
                        checked={allSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someSelected && !allSelected;
                        }}
                        onChange={toggleAll}
                        disabled={selectable.length === 0}
                      />
                    </th>
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    <th className="px-3 py-2 font-medium">Movimiento</th>
                    <th className="px-3 py-2 font-medium">Detalle</th>
                    <th className="px-3 py-2 font-medium">Recibo</th>
                    <th className="px-3 py-2 text-right font-medium">Importe</th>
                    {isAdmin && <th className="w-10 px-2 py-2" aria-label="Acciones" />}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visible.map((movement) => {
                    const value = signedAmount(movement);
                    const reversed = (movement.reversals?.length ?? 0) > 0;
                    const canReverse =
                      isAdmin &&
                      isOpen &&
                      ["INCOME", "EXPENSE", "ADJUSTMENT"].includes(movement.type) &&
                      !movement.paymentOrder &&
                      !movement.cashTransfer &&
                      movement.renditionItemId == null &&
                      movement.reversalOfId == null &&
                      !reversed;
                    const category =
                      (movement.expenseCategoryCode &&
                        categoryName.get(movement.expenseCategoryCode)) ||
                      (movement.purpose && movement.purpose !== "EXPENSE"
                        ? purposeLabels[movement.purpose]
                        : null);
                    return (
                      <tr
                        key={movement.id}
                        className={cn(
                          reversed && "text-muted-foreground",
                          selected.has(movement.id) && "bg-primary/5",
                        )}
                      >
                        <td className="py-2.5 pl-3 pr-0">
                          {hasReceipt(movement) && (
                            <input
                              type="checkbox"
                              className="size-4 accent-primary align-middle"
                              aria-label={`Seleccionar recibo ${movement.receiptNumber}`}
                              checked={selected.has(movement.id)}
                              onChange={() => toggle(movement.id)}
                            />
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                          {formatDate(movement.movementDate)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <MovementIcon type={movement.type} />
                            {movementLabels[movement.type] ?? movement.type}
                          </span>
                          {(category || reversed || movement.reversalOfId) && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {category && <StatusBadge>{category}</StatusBadge>}
                              {reversed && <StatusBadge tone="danger">Reversado</StatusBadge>}
                              {movement.reversalOfId && (
                                <StatusBadge tone="warning">Reversa</StatusBadge>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="max-w-72 px-3 py-2.5">
                          {movement.counterpartyName && (
                            <p className="truncate font-medium">{movement.counterpartyName}</p>
                          )}
                          <p className="line-clamp-2 text-xs text-muted-foreground">
                            {movement.description ||
                              movement.paymentOrder?.number ||
                              movement.cashTransfer?.number ||
                              "—"}
                          </p>
                          {movement.createdBy && (
                            <p className="text-[11px] text-muted-foreground/80">
                              Registró {movement.createdBy.username}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {hasReceipt(movement) ? (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setPreview(movement)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded font-mono text-xs text-primary hover:underline"
                                title="Ver recibo"
                              >
                                <FileText className="size-3.5" />
                                {movement.receiptNumber}
                              </button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7"
                                aria-label={`Descargar recibo ${movement.receiptNumber}`}
                                disabled={downloadReceipt.isPending}
                                onClick={() =>
                                  downloadReceipt.mutate({
                                    id: movement.id,
                                    number: movement.receiptNumber!,
                                  })
                                }
                              >
                                <Download className="size-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">
                              {movement.cashTransfer?.number ??
                                movement.paymentOrder?.number ??
                                "—"}
                            </span>
                          )}
                        </td>
                        <td
                          className={cn(
                            "whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums",
                            !reversed && (value < 0 ? "text-rose-600" : "text-emerald-700"),
                            reversed && "line-through",
                          )}
                        >
                          {value < 0 ? "− " : "+ "}
                          {formatMoney(Math.abs(value))}
                        </td>
                        {isAdmin && (
                          <td className="px-2 py-2.5">
                            {canReverse && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7 text-muted-foreground"
                                aria-label="Reversar movimiento"
                                title="Reversar"
                                onClick={() => setReversing(movement)}
                              >
                                <Undo2 className="size-3.5" />
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {visible.length === 0 && (
                    <tr>
                      <td
                        colSpan={isAdmin ? 7 : 6}
                        className="px-3 py-8 text-center text-sm text-muted-foreground"
                      >
                        Ningún movimiento coincide con el filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t px-3 py-2 text-xs text-muted-foreground">
              <span>
                {visible.length} movimiento{visible.length === 1 ? "" : "s"}
                {movements.length >= 100 && " (los 100 más recientes)"}
              </span>
              <span>
                Entradas{" "}
                <span className="font-medium tabular-nums text-emerald-700">
                  {formatMoney(totals.incoming)}
                </span>
              </span>
              <span>
                Salidas{" "}
                <span className="font-medium tabular-nums text-rose-600">
                  {formatMoney(totals.outgoing)}
                </span>
              </span>
            </div>
          </>
        )}
      </div>

      <MovementDialog
        box={box}
        type={movementType}
        onOpenChange={(open) => !open && setMovementType(null)}
        onCreated={(movement) => {
          if (movement?.id && movement.receiptNumber) setPreview(movement);
        }}
      />
      {isAdmin && (
        <CloseCashBoxDialog box={box} open={closing} onOpenChange={setClosing} />
      )}
      <ReverseDialog
        open={reversing !== null}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Reversar movimiento"
        description={
          reversing
            ? `Se registra un movimiento inverso de ${formatMoney(reversing.amount)} con su propio recibo. El original se conserva.`
            : ""
        }
        pending={reverseMovement.isPending}
        onConfirm={(reason) =>
          reversing &&
          reverseMovement.mutate(
            { id: reversing.id, dto: { reason } },
            { onSuccess: () => setReversing(null) },
          )
        }
      />
      <ExportMovementsDialog box={box} open={exporting} onOpenChange={setExporting} />
      <ReceiptPreviewDialog
        movement={preview}
        onOpenChange={(open) => !open && setPreview(null)}
      />
    </section>
  );
}

function MovementIcon({ type }: { type: CashMovement["type"] }) {
  const base = "size-4 shrink-0";
  switch (type) {
    case "INCOME":
      return <ArrowDownLeft className={cn(base, "text-emerald-600")} />;
    case "EXPENSE":
      return <ArrowUpRight className={cn(base, "text-rose-600")} />;
    case "TRANSFER_IN":
    case "TRANSFER_OUT":
      return <ArrowLeftRight className={cn(base, "text-sky-600")} />;
    case "ADJUSTMENT":
      return <SlidersHorizontal className={cn(base, "text-amber-600")} />;
    default:
      return <Minus className={cn(base, "text-muted-foreground")} />;
  }
}
