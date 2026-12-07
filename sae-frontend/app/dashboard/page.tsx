// filepath: sae-frontend/app/dashboard/page.tsx
"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  HandCoins,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorState, formatMoney } from "@/components/treasury/treasury-ui";
import { useDashboardSummary, type DashboardSummary } from "@/lib/hooks/useDashboard";
import { useTreasuryCashBoxes } from "@/lib/hooks/useTreasury";
import { routes } from "@/lib/routes";
import { payrollPeriodLabel } from "@/lib/types/domain/payroll";
import { cn } from "@/lib/utils";

const shortcuts: Array<{ title: string; links: Array<{ title: string; href: string }> }> = [
  {
    title: "Personal",
    links: [
      { title: "Empleados", href: routes.employees.list },
      { title: "Nuevo empleado", href: routes.employees.new },
      { title: "Vacaciones", href: routes.employees.vacation },
    ],
  },
  {
    title: "Flota",
    links: [
      { title: "Equipos", href: routes.equipments.list },
      { title: "Plantillas de ejes", href: routes.equipments.axleTemplates },
      { title: "Asignación de neumáticos", href: routes.tires.assignments },
      { title: "Stock de neumáticos", href: routes.tires.stock },
    ],
  },
  {
    title: "Administración",
    links: [
      { title: "Empresas", href: routes.companies.list },
      { title: "Tesorería", href: routes.treasury.root },
      { title: "Configuración", href: routes.settings.root },
    ],
  },
];

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("es-AR", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(new Date()),
  );
  if (hour < 13) return "Buen día";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function todayLabel() {
  const text = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default function DashboardPage() {
  return (
    <DashboardLayout>
      <DashboardContent />
    </DashboardLayout>
  );
}

function DashboardContent() {
  const { data: session } = useSession();
  const summary = useDashboardSummary();
  const isAdmin = session?.user?.role === "ADMIN";
  const userName = session?.user?.name || session?.user?.username || "";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{todayLabel()}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {greeting()}
          {userName ? `, ${userName}` : ""}
        </h1>
      </div>

      {summary.error && <QueryErrorState error={summary.error} />}

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.data ? (
          <KpiTiles data={summary.data} />
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[118px]" />)
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {isAdmin && (
            <Panel title="Pendientes" icon={ClipboardCheck}>
              {summary.data?.admin ? (
                <PendingList admin={summary.data.admin} />
              ) : (
                <Skeleton className="h-32" />
              )}
            </Panel>
          )}
          <Panel title="Accesos directos">
            <div className="grid gap-4 sm:grid-cols-3">
              {shortcuts.map((group) => (
                <div key={group.title}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.title}
                  </p>
                  <ul className="space-y-1">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          className="group flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                          {link.title}
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <CashBoxesPanel />
          {isAdmin && summary.data?.admin && (
            <Panel title="Cuentas del personal" icon={HandCoins} href={routes.payroll.root}>
              <dl className="space-y-3 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">La empresa debe</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatMoney(summary.data.admin.payroll.owedToEmployees)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">Le deben a la empresa</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatMoney(summary.data.admin.payroll.owedByEmployees)}
                  </dd>
                </div>
                <p className="text-xs text-muted-foreground">
                  {summary.data.admin.payroll.employeesWithBalance === 0
                    ? "Todas las cuentas están saldadas."
                    : `${summary.data.admin.payroll.employeesWithBalance} empleados con saldo.`}
                </p>
              </dl>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Indicadores ──────────────────────────────────────────────────────────

function KpiTiles({ data }: { data: DashboardSummary }) {
  const tiles: Array<{
    title: string;
    value: number;
    detail: string;
    icon: LucideIcon;
    href: string;
  }> = [
    {
      title: "Empleados activos",
      value: data.employees.active,
      detail: [
        data.employees.onVacationToday
          ? `${data.employees.onVacationToday} de vacaciones hoy`
          : "Nadie de vacaciones hoy",
        data.employees.suspended ? `${data.employees.suspended} suspendidos` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      icon: Users,
      href: routes.employees.list,
    },
    {
      title: "Equipos activos",
      value: data.equipment.active,
      detail: data.equipment.maintenance
        ? `${data.equipment.maintenance} en mantenimiento`
        : "Ninguno en mantenimiento",
      icon: Wrench,
      href: routes.equipments.list,
    },
    {
      title: "Neumáticos montados",
      value: data.tires.inUse,
      detail: [
        `${data.tires.inStock} en stock`,
        data.tires.underRepair + data.tires.recap
          ? `${data.tires.underRepair + data.tires.recap} en reparación o recapado`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      icon: CircleDot,
      href: routes.tires.stock,
    },
    {
      title: "Empresas",
      value: data.companies.total,
      detail: "Registradas en el sistema",
      icon: Building2,
      href: routes.companies.list,
    },
  ];

  return (
    <>
      {tiles.map((tile) => (
        <Link
          key={tile.title}
          href={tile.href}
          className="group rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">{tile.title}</p>
            <span className="rounded-md bg-primary/10 p-1.5 text-primary">
              <tile.icon className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
            {tile.value.toLocaleString("es-AR")}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{tile.detail}</p>
        </Link>
      ))}
    </>
  );
}

// ── Pendientes (ADMIN) ───────────────────────────────────────────────────

function PendingList({ admin }: { admin: NonNullable<DashboardSummary["admin"]> }) {
  const { payroll, treasury } = admin;
  const period = payrollPeriodLabel(payroll.periodYear, payroll.periodMonth);
  const items: Array<{ tone: "ok" | "todo"; text: string; href: string; action: string }> = [];

  if (payroll.runs.length === 0) {
    items.push({
      tone: "todo",
      text: `Sueldos de ${period} sin liquidar`,
      href: routes.payroll.root,
      action: "Liquidar",
    });
  }
  for (const run of payroll.runs) {
    const done = run.status === "CONFIRMED" && run.depositsRegistered;
    items.push({
      tone: done ? "ok" : "todo",
      text: done
        ? `Sueldos de ${period} liquidados y depositados · ${run.companyName}`
        : run.status === "DRAFT"
          ? `Liquidación de ${period} en borrador · ${run.companyName}`
          : `Faltan registrar los depósitos de ${period} · ${run.companyName}`,
      href: routes.payroll.root,
      action: done ? "Ver" : "Continuar",
    });
  }
  if (treasury.pendingPaymentOrders > 0) {
    items.push({
      tone: "todo",
      text: `${treasury.pendingPaymentOrders} órdenes de pago pendientes por ${formatMoney(treasury.pendingPaymentOrdersAmount)}`,
      href: routes.treasury.root,
      action: "Pagar",
    });
  }
  if (treasury.submittedRenditions > 0) {
    items.push({
      tone: "todo",
      text: `${treasury.submittedRenditions} rendiciones para revisar`,
      href: routes.treasury.root,
      action: "Revisar",
    });
  }

  const pending = items.filter((i) => i.tone === "todo").length;

  return (
    <div className="space-y-3">
      {pending === 0 && (
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          No hay tareas pendientes.
        </p>
      )}
      <ul className="divide-y rounded-lg border">
        {items.map((item) => (
          <li key={item.text} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            {item.tone === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            )}
            <span className="min-w-0 flex-1">{item.text}</span>
            <Link
              href={item.href}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              {item.action}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Cajas ────────────────────────────────────────────────────────────────

function CashBoxesPanel() {
  const boxes = useTreasuryCashBoxes();
  const open = (boxes.data ?? []).filter((b) => b.status === "OPEN");
  const total = open.reduce((sum, b) => sum + Number(b.currentBalance), 0);

  return (
    <Panel title="Cajas abiertas" icon={Wallet} href={routes.treasury.root}>
      {boxes.isLoading ? (
        <Skeleton className="h-28" />
      ) : boxes.error ? (
        <p className="text-sm text-muted-foreground">No se pudieron cargar las cajas.</p>
      ) : open.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay cajas abiertas.</p>
      ) : (
        <div className="space-y-3">
          <p className="text-2xl font-semibold tabular-nums">{formatMoney(total)}</p>
          <ul className="space-y-1.5 text-sm">
            {open.slice(0, 5).map((box) => (
              <li key={box.id} className="flex items-baseline justify-between gap-2">
                <span className="truncate text-muted-foreground">{box.name}</span>
                <span
                  className={cn(
                    "shrink-0 tabular-nums",
                    Number(box.currentBalance) < 0 && "text-destructive",
                  )}
                >
                  {formatMoney(box.currentBalance)}
                </span>
              </li>
            ))}
          </ul>
          {open.length > 5 && (
            <p className="text-xs text-muted-foreground">y {open.length - 5} cajas más</p>
          )}
        </div>
      )}
    </Panel>
  );
}

// ── Contenedor ───────────────────────────────────────────────────────────

function Panel({
  title,
  icon: Icon,
  href,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Ver todo
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
