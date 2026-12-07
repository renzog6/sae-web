"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Banknote,
  ClipboardList,
  Landmark,
  Wallet,
} from "lucide-react";
import {
  useTreasuryCashBoxes,
  useTreasuryPaymentOrders,
  useTreasuryRenditions,
} from "@/lib/hooks/useTreasury";
import { CashBoxesPanel } from "./cash-boxes-panel";
import { PaymentsPanel } from "./payments-panel";
import { RenditionsPanel } from "./renditions-panel";
import { TransfersPanel } from "./transfers-panel";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateCashBoxDialog } from "./cash-box-dialogs";
import {
  EmptyState,
  formatMoney,
  QueryErrorState,
} from "./treasury-ui";

type TreasuryTab = "cash-boxes" | "transfers" | "payments" | "renditions";

const tabs: Array<{
  id: TreasuryTab;
  label: string;
  icon: typeof Wallet;
}> = [
  { id: "cash-boxes", label: "Cajas y movimientos", icon: Wallet },
  { id: "transfers", label: "Transferencias", icon: ArrowLeftRight },
  { id: "payments", label: "Pagos", icon: Banknote },
  { id: "renditions", label: "Rendiciones", icon: ClipboardList },
];

export function TreasuryWorkspace() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const isAdmin = session?.user?.role === "ADMIN";
  const canAccess = isAdmin || session?.user?.role === "USER";

  useEffect(() => {
    if (status === "authenticated" && !canAccess) {
      router.replace("/forbidden");
    }
  }, [canAccess, router, status]);

  if (status === "loading" || !canAccess) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Cargando tesorería…</p>
      </div>
    );
  }

  return <TreasuryDashboard isAdmin={isAdmin} />;
}

function TreasuryDashboard({ isAdmin }: { isAdmin: boolean }) {
  const {
    data: cashBoxes = [],
    isLoading: boxesLoading,
  } = useTreasuryCashBoxes();
  const {
    data: paymentOrders = [],
    isError: paymentsError,
    error: paymentsErrorDetail,
  } = useTreasuryPaymentOrders(isAdmin);
  const {
    data: renditions = [],
    isError: renditionsError,
    error: renditionsErrorDetail,
  } = useTreasuryRenditions();
  const [activeTab, setActiveTab] = useState<TreasuryTab>("cash-boxes");
  const [selectedBoxId, setSelectedBoxId] = useState(0);
  const [creatingBox, setCreatingBox] = useState(false);

  const openBoxes = cashBoxes.filter((box) => box.status === "OPEN");
  const totalBalance = useMemo(
    () =>
      openBoxes.reduce((sum, box) => sum + Number(box.currentBalance || 0), 0),
    [openBoxes],
  );
  const pendingPayments = paymentOrders.filter(
    (order) => order.status === "PENDING",
  ).length;
  const pendingRenditions = renditions.filter(
    (rendition) => rendition.status === "SUBMITTED",
  ).length;
  const badges: Partial<Record<TreasuryTab, number>> = {
    payments: pendingPayments,
    renditions: pendingRenditions,
  };

  return (
    <div className="mx-auto max-w-screen-2xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Tesorería</h1>
          <p className="text-sm text-muted-foreground">
            Cajas, pagos, transferencias y rendiciones sobre un libro de
            movimientos auditable.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setCreatingBox(true)}>
            <Plus className="mr-1.5 size-4" />
            Nueva caja
          </Button>
        )}
      </header>

      {isAdmin && paymentsError && <QueryErrorState error={paymentsErrorDetail} />}
      {renditionsError && <QueryErrorState error={renditionsErrorDetail} />}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard
          icon={<Wallet className="size-4" />}
          label="Saldo en cajas abiertas"
          value={formatMoney(totalBalance)}
          loading={boxesLoading}
        />
        <SummaryCard
          icon={<Landmark className="size-4" />}
          label="Cajas abiertas"
          value={String(openBoxes.length)}
          detail={
            cashBoxes.length > openBoxes.length
              ? `${cashBoxes.length - openBoxes.length} cerrada(s)`
              : undefined
          }
          loading={boxesLoading}
        />
        {isAdmin && (
          <SummaryCard
            icon={<Banknote className="size-4" />}
            label="Órdenes de pago pendientes"
            value={String(pendingPayments)}
            highlight={pendingPayments > 0}
            onClick={() => setActiveTab("payments")}
          />
        )}
        <SummaryCard
          icon={<ClipboardList className="size-4" />}
          label={isAdmin ? "Rendiciones por revisar" : "Mis rendiciones presentadas"}
          value={String(pendingRenditions)}
          highlight={isAdmin && pendingRenditions > 0}
          onClick={() => setActiveTab("renditions")}
        />
      </section>

      <div className="border-b">
        <nav
          className="-mb-px flex gap-1 overflow-x-auto"
          aria-label="Secciones de tesorería"
        >
          {tabs
            .filter(({ id }) => isAdmin || id === "cash-boxes" || id === "renditions")
            .map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                  activeTab === id
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground"
                }`}
              >
                <Icon className="size-4" />
                {label}
                {!!badges[id] && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold tabular-nums text-amber-800">
                    {badges[id]}
                  </span>
                )}
              </button>
            ))}
        </nav>
      </div>

      {cashBoxes.length === 0 && activeTab !== "cash-boxes" ? (
        <EmptyState>
          Primero creá una caja para habilitar las operaciones de tesorería.
        </EmptyState>
      ) : (
        <>
          {activeTab === "cash-boxes" && (
            <CashBoxesPanel
              isAdmin={isAdmin}
              selectedBoxId={selectedBoxId}
              onSelectBox={setSelectedBoxId}
              onCreateBox={() => setCreatingBox(true)}
            />
          )}
          {isAdmin && activeTab === "transfers" && <TransfersPanel />}
          {isAdmin && activeTab === "payments" && <PaymentsPanel />}
          {activeTab === "renditions" && <RenditionsPanel isAdmin={isAdmin} />}
        </>
      )}

      {isAdmin && (
        <CreateCashBoxDialog
          open={creatingBox}
          onOpenChange={setCreatingBox}
          onCreated={(box) => {
            setActiveTab("cash-boxes");
            setSelectedBoxId(box.id);
          }}
        />
      )}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  detail,
  highlight,
  loading,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail?: string;
  highlight?: boolean;
  loading?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-24" />
      ) : (
        <p
          className={`mt-1 whitespace-nowrap text-xl font-semibold tabular-nums sm:text-2xl ${
            highlight ? "text-amber-700" : ""
          }`}
        >
          {value}
        </p>
      )}
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/40"
    >
      {content}
    </button>
  ) : (
    <div className="rounded-lg border bg-card p-3 shadow-sm">{content}</div>
  );
}
