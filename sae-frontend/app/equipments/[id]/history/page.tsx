// filepath: sae-frontend/app/equipments/[id]/history/page.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionInvoices } from "@/components/equipment/transaction-invoices";
import { Skeleton } from "@/components/ui/skeleton";
import { useEquipments } from "@/lib/hooks/useEquipments";
import { useTireAssignments } from "@/lib/hooks/useTires";
import { useEquipmentTransactionsByEquipment } from "@/lib/hooks/useEquipmentTransactions";
import {
  canTransact,
  equipmentTransactionUtils,
} from "@/lib/utils/equipment-transaction";
import { routes } from "@/lib/routes";
import { axleShortLabel, slotShortLabel } from "@/lib/utils/axle-layout";
import { formatDate } from "@/lib/utils/date";
import { formatKm } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import {
  Currency,
  EquipmentTransactionType,
  type EquipmentTransaction,
  type TransactionInvoice,
} from "@/lib/types/domain/equipment-transaction";
import type { TireAssignment } from "@/lib/types/domain/tire";

type Kind = "tires" | "transactions" | "system";

interface TimelineEntry {
  key: string;
  kind: Kind;
  date: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href?: string;
  /** Facturas descargables (compras y ventas) */
  invoices?: TransactionInvoice[];
}

const FILTERS: { value: Kind | "all"; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "tires", label: "Neumáticos" },
  { value: "transactions", label: "Compras y ventas" },
];

function positionLabel(a: TireAssignment) {
  const p = a.positionConfig;
  if (!p) return "";
  const axle = p.axle ? axleShortLabel(p.axle) : "";
  return [`posición ${slotShortLabel(p)}`, axle].filter(Boolean).join(", ");
}

function tireEntries(assignments: TireAssignment[]): TimelineEntry[] {
  return assignments.flatMap((a) => {
    const serial = a.tire?.serialNumber ?? `#${a.tireId}`;
    const model = [a.tire?.model?.brand?.name, a.tire?.model?.name]
      .filter(Boolean)
      .join(" ");
    const href = `/tires/${a.tireId}`;
    const entries: TimelineEntry[] = [
      {
        key: `mount-${a.id}`,
        kind: "tires",
        date: a.startDate,
        icon: ArrowDownToLine,
        title: `Montaje del neumático ${serial}`,
        detail: [
          positionLabel(a),
          model,
          a.kmAtStart != null ? `a los ${formatKm(a.kmAtStart)}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        href,
      },
    ];
    if (a.endDate) {
      entries.push({
        key: `unmount-${a.id}`,
        kind: "tires",
        date: a.endDate,
        icon: ArrowUpFromLine,
        title: `Desmontaje del neumático ${serial}`,
        detail: [
          positionLabel(a),
          a.kmAtEnd != null ? `a los ${formatKm(a.kmAtEnd)}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        href,
      });
    }
    return entries;
  });
}

/** «US$ 25.000,00 (TC 1.050,00 = $ 26.250.000,00)» o el importe en pesos. */
function transactionAmount(t: EquipmentTransaction): string {
  const amount = equipmentTransactionUtils.formatAmount(Number(t.amount), t.currency);
  if (t.currency === Currency.ARS || !t.exchangeRate || t.amountARS == null) {
    return amount;
  }
  const rate = equipmentTransactionUtils.formatExchangeRate(Number(t.exchangeRate));
  const ars = equipmentTransactionUtils.formatAmount(Number(t.amountARS), Currency.ARS);
  return `${amount} (TC ${rate} = ${ars})`;
}

function transactionEntries(txs: EquipmentTransaction[]): TimelineEntry[] {
  return txs.map((t) => {
    const isPurchase = t.type === EquipmentTransactionType.PURCHASE;
    const company = t.company?.name
      ? `${isPurchase ? "Proveedor" : "Cliente"}: ${t.company.name}`
      : undefined;
    return {
      key: `tx-${t.id}`,
      kind: "transactions",
      date: t.transactionDate,
      icon: isPurchase ? ShoppingCart : Tag,
      title: isPurchase ? "Compra del equipo" : "Venta del equipo",
      detail: [transactionAmount(t), company, t.observation?.trim()]
        .filter(Boolean)
        .join(" · "),
      invoices: t.invoices,
    };
  });
}

const isKind = (value: string | null): value is Kind | "all" =>
  value === "all" || FILTERS.some((f) => f.value === value);

export default function EquipmentHistoryPage() {
  const params = useParams<{ id: string }>();
  const equipmentId = Number(params?.id);
  // ?filter=transactions abre directamente «Compras y ventas».
  const filterParam = useSearchParams().get("filter");
  const [filter, setFilter] = useState<Kind | "all">(
    isKind(filterParam) ? filterParam : "all"
  );
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const { useGetById } = useEquipments();
  const { data: equipment } = useGetById(equipmentId);
  const { useGetByEquipment } = useTireAssignments();
  const assignmentsQuery = useGetByEquipment(equipmentId);
  const transactionsQuery = useEquipmentTransactionsByEquipment(equipmentId);
  const equipmentTransactions = useMemo(
    () => (Array.isArray(transactionsQuery.data) ? transactionsQuery.data : []),
    [transactionsQuery.data]
  );

  const entries = useMemo(() => {
    const all: TimelineEntry[] = [
      ...tireEntries(assignmentsQuery.data ?? []),
      ...transactionEntries(equipmentTransactions),
    ];
    if (equipment?.createdAt) {
      all.push({
        key: "created",
        kind: "system",
        date: equipment.createdAt,
        icon: Plus,
        title: "Alta del equipo en el sistema",
      });
    }
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }, [assignmentsQuery.data, equipmentTransactions, equipment?.createdAt]);

  const visible =
    filter === "all" ? entries : entries.filter((e) => e.kind === filter);
  const isLoading = assignmentsQuery.isLoading || transactionsQuery.isLoading;
  const isError = assignmentsQuery.isError || transactionsQuery.isError;

  return (
    <Card>
      <CardContent className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filtrar historial"
            className="inline-flex w-fit rounded-lg border p-0.5"
          >
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === f.value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          {isAdmin && equipment && (
            <div className="flex flex-wrap gap-2">
              {transactionsQuery.isSuccess &&
                canTransact(equipmentId, EquipmentTransactionType.PURCHASE, equipmentTransactions) && (
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`${routes.equipments.transactions.new}?type=${EquipmentTransactionType.PURCHASE}&equipmentId=${equipmentId}`}
                  >
                    <ShoppingCart aria-hidden />
                    Registrar compra
                  </Link>
                </Button>
              )}
              {transactionsQuery.isSuccess &&
                canTransact(equipmentId, EquipmentTransactionType.SALE, equipmentTransactions) && (
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`${routes.equipments.transactions.new}?type=${EquipmentTransactionType.SALE}&equipmentId=${equipmentId}`}
                  >
                    <ShoppingBag aria-hidden />
                    Registrar venta
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>

        {isError && (
          <p role="alert" className="text-sm text-destructive">
            No se pudo cargar parte del historial. Lo que se muestra puede estar
            incompleto.
          </p>
        )}

        {isLoading ? (
          <div className="space-y-4" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <History className="size-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              {filter === "transactions" ? "Sin compras ni ventas" : "Sin movimientos"}
            </p>
            <p className="text-sm text-muted-foreground">
              {filter === "transactions"
                ? "La compra y la venta del equipo aparecerán acá."
                : "Los montajes de neumáticos, compras y ventas aparecerán acá."}
            </p>
          </div>
        ) : (
          <ol className="relative ml-4 space-y-6 border-l pl-6">
            {visible.map((entry) => {
              const Icon = entry.icon;
              return (
                <li key={entry.key} className="relative">
                  <span
                    className="absolute -left-[2.3rem] flex size-8 items-center justify-center rounded-full border bg-background text-muted-foreground"
                    aria-hidden
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <p className="text-sm font-medium">
                      {entry.href ? (
                        <Link
                          href={entry.href}
                          className="underline-offset-4 hover:underline"
                        >
                          {entry.title}
                        </Link>
                      ) : (
                        entry.title
                      )}
                    </p>
                    <time
                      dateTime={entry.date}
                      className="shrink-0 text-xs text-muted-foreground tabular-nums"
                    >
                      {formatDate(entry.date)}
                    </time>
                  </div>
                  {entry.detail && (
                    <p className="text-sm text-muted-foreground">
                      {entry.detail}
                    </p>
                  )}
                  <TransactionInvoices
                    invoices={entry.invoices}
                    className="mt-1.5"
                  />
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
