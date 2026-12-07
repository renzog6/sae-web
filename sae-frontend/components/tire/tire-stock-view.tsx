// filepath: sae-frontend/components/tire/tire-stock-view.tsx
"use client";

import React, { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronDown,
  CircleDot,
  LifeBuoy,
  Package,
  Plus,
  Search,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  useTireStockSummary,
  useTiresInStockBySize,
} from "@/lib/hooks/useTireStock";
import type {
  TireStockCoverage,
  TireStockSizeRow,
} from "@/lib/types/domain/tire";

type CoverageFilter = "all" | TireStockCoverage;

const COVERAGE: Record<
  TireStockCoverage,
  { label: string; badge: string; hint: string }
> = {
  SHORTAGE: {
    label: "Faltante",
    badge: "bg-red-50 text-red-700 ring-red-200",
    hint: "Hay posiciones libres que el stock no cubre",
  },
  EXACT: {
    label: "Justo",
    badge: "bg-amber-50 text-amber-800 ring-amber-200",
    hint: "El stock cubre las posiciones libres, sin sobrante",
  },
  COVERED: {
    label: "Cubierto",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    hint: "Sobra stock para las posiciones libres",
  },
  NO_DEMAND: {
    label: "Sin demanda",
    badge: "bg-slate-50 text-slate-600 ring-slate-200",
    hint: "Ningún eje de la flota tiene esta medida",
  },
};

const FILTERS: Array<{ value: CoverageFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "SHORTAGE", label: "Faltante" },
  { value: "EXACT", label: "Justo" },
  { value: "COVERED", label: "Cubierto" },
  { value: "NO_DEMAND", label: "Sin demanda" },
];

const nf = new Intl.NumberFormat("es-AR");

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * Stock frente a demanda por medida: cuánto hay, cuánto vuelve de taller,
 * cuánto pide la flota (según la medida de cada eje) y dónde falta.
 */
export function TireStockView() {
  const { data, isLoading, isError, refetch } = useTireStockSummary();
  const [search, setSearch] = useState("");
  const [coverage, setCoverage] = useState<CoverageFilter>("all");
  const [expanded, setExpanded] = useState<number | null>(null);

  const rows = useMemo(() => data?.data ?? [], [data]);

  const searched = useMemo(() => {
    const terms = normalize(search.trim()).split(/\s+/).filter(Boolean);
    if (!terms.length) return rows;
    return rows.filter((r) => {
      const text = normalize(
        [
          r.mainCode,
          ...r.aliases,
          ...r.models.flatMap((m) => [m.brand ?? "", m.name]),
        ].join(" ")
      );
      return terms.every((t) => text.includes(t));
    });
  }, [rows, search]);

  const counts = useMemo(() => {
    const c: Record<CoverageFilter, number> = {
      all: searched.length,
      SHORTAGE: 0,
      EXACT: 0,
      COVERED: 0,
      NO_DEMAND: 0,
    };
    for (const r of searched) c[r.coverage]++;
    return c;
  }, [searched]);

  const visible = useMemo(
    () =>
      coverage === "all"
        ? searched
        : searched.filter((r) => r.coverage === coverage),
    [searched, coverage]
  );

  const totals = data?.totals;

  return (
    <div className="w-full space-y-4 md:p-2">
      {/* Encabezado */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Stock de neumáticos
          </h1>
          <p className="text-sm text-muted-foreground">
            Stock por medida frente a lo que pide la flota según la medida de
            cada eje.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/tires/list">Ver listado</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/tires/new">
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo neumático
            </Link>
          </Button>
        </div>
      </header>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icon={<Package className="h-4 w-4" />}
          label="En stock"
          value={totals?.inStock}
          detail={
            totals &&
            `${nf.format(totals.inStockNew)} nuevos · ${nf.format(totals.inStockRecapped)} recapados`
          }
          loading={isLoading}
        />
        <Kpi
          icon={<Wrench className="h-4 w-4" />}
          label="En taller"
          value={totals ? totals.underRepair + totals.inRecap : undefined}
          detail={
            totals &&
            `${nf.format(totals.underRepair)} en reparación · ${nf.format(totals.inRecap)} en recapado`
          }
          loading={isLoading}
        />
        <Kpi
          icon={<CircleDot className="h-4 w-4" />}
          label="Posiciones libres"
          value={totals?.freePositions}
          detail={
            totals &&
            (totals.spareFree
              ? `en la flota · ${nf.format(totals.spareFree)} auxilio(s) vacío(s)`
              : `en la flota · ${nf.format(totals.mounted)} montados`)
          }
          loading={isLoading}
        />
        <Kpi
          icon={<AlertTriangle className="h-4 w-4" />}
          label="Medidas con faltante"
          value={totals?.sizesWithShortage}
          detail={
            totals &&
            (totals.shortage
              ? `faltan ${nf.format(totals.shortage)} neumático(s)`
              : "el stock cubre la flota")
          }
          tone={totals?.sizesWithShortage ? "bad" : "ok"}
          loading={isLoading}
        />
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setSearch("")}
            placeholder="Medida, alias, marca o modelo…"
            className="h-9 pl-8 pr-8"
            aria-label="Buscar medida"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Borrar búsqueda"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div
          role="radiogroup"
          aria-label="Filtrar por cobertura"
          className="flex flex-wrap gap-1"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={coverage === f.value}
              onClick={() => setCoverage(f.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                coverage === f.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {f.label}{" "}
              <span className="tabular-nums opacity-70">{counts[f.value]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tabla por medida */}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-2 sm:px-3 font-medium">Medida</th>
              <th className="whitespace-nowrap px-2 py-2 sm:px-3 text-right font-medium">En stock</th>
              <th className="hidden px-2 py-2 sm:px-3 text-right font-medium md:table-cell">
                En taller
              </th>
              <th className="hidden px-2 py-2 sm:px-3 text-right font-medium md:table-cell">
                Montados
              </th>
              <th className="hidden px-2 py-2 sm:px-3 font-medium sm:table-cell">Flota</th>
              <th className="px-2 py-2 sm:px-3 text-right font-medium">Libres</th>
              <th className="px-2 py-2 sm:px-3 font-medium">Cobertura</th>
              <th className="hidden w-8 px-2 py-2 sm:table-cell" aria-label="Desplegar" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td colSpan={8} className="px-2 py-2.5 sm:px-3">
                    <Skeleton className="h-5 w-full" />
                  </td>
                </tr>
              ))
            ) : isError ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center">
                  <p className="text-sm text-destructive">
                    No se pudo cargar el stock.
                  </p>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => refetch()}
                  >
                    Reintentar
                  </Button>
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-10 text-center text-sm text-muted-foreground"
                >
                  {rows.length === 0
                    ? "No hay neumáticos cargados ni ejes con medida definida."
                    : "Ninguna medida coincide con los filtros."}
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <SizeRow
                  key={row.sizeId}
                  row={row}
                  open={expanded === row.sizeId}
                  onToggle={() =>
                    setExpanded((prev) =>
                      prev === row.sizeId ? null : row.sizeId
                    )
                  }
                />
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        La demanda cuenta las posiciones de los ejes con medida definida en
        equipos activos. Los ejes sin medida no suman demanda: definila en el
        configurador de ejes de cada equipo.
      </p>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  detail,
  tone,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value?: number;
  detail?: string | false;
  tone?: "ok" | "bad";
  loading?: boolean;
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-16" />
      ) : (
        <p
          className={cn(
            "mt-1 text-2xl font-semibold tabular-nums",
            tone === "bad" && value ? "text-red-600" : undefined
          )}
        >
          {nf.format(value ?? 0)}
        </p>
      )}
      {detail && (
        <p className="text-xs text-muted-foreground">{detail}</p>
      )}
    </div>
  );
}

function SizeRow({
  row,
  open,
  onToggle,
}: {
  row: TireStockSizeRow;
  open: boolean;
  onToggle: () => void;
}) {
  const c = COVERAGE[row.coverage];
  const fleetPct = row.fleet.positions
    ? Math.round((row.fleet.mounted / row.fleet.positions) * 100)
    : 0;
  const inShop = row.underRepair + row.inRecap;
  const detailId = `stock-size-${row.sizeId}`;

  return (
    <Fragment>
      <tr
        className={cn(
          "cursor-pointer border-b transition-colors hover:bg-muted/40",
          open && "bg-muted/30"
        )}
        onClick={onToggle}
      >
        <td className="px-2 py-2.5 sm:px-3">
          <button
            type="button"
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
          >
            <span className="font-mono font-semibold">{row.mainCode}</span>
            {row.aliases.length > 0 && (
              <span className="ml-1.5 hidden font-mono sm:inline text-xs text-muted-foreground">
                ≡ {row.aliases.join(", ")}
              </span>
            )}
          </button>
        </td>
        <td className="px-2 py-2.5 sm:px-3 text-right tabular-nums">
          <span className="font-semibold">{nf.format(row.stock.total)}</span>
          {row.stock.recapped > 0 && (
            <span className="block text-[11px] text-muted-foreground">
              {row.stock.recapped} recap.
            </span>
          )}
        </td>
        <td className="hidden px-2 py-2.5 sm:px-3 text-right tabular-nums text-muted-foreground md:table-cell">
          {inShop ? nf.format(inShop) : "—"}
        </td>
        <td className="hidden px-2 py-2.5 sm:px-3 text-right tabular-nums text-muted-foreground md:table-cell">
          {row.mounted ? nf.format(row.mounted) : "—"}
        </td>
        <td className="hidden px-2 py-2.5 sm:px-3 sm:table-cell">
          {row.fleet.positions ? (
            <div
              className="flex min-w-24 items-center gap-2"
              title={`${row.fleet.mounted} de ${row.fleet.positions} posiciones con neumático`}
            >
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-sky-500"
                  style={{ width: `${fleetPct}%` }}
                />
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                {row.fleet.mounted}/{row.fleet.positions}
              </span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </td>
        <td className="px-2 py-2.5 sm:px-3 text-right tabular-nums">
          {row.fleet.free ? nf.format(row.fleet.free) : "—"}
          {row.fleet.spareFree > 0 && (
            <span
              className="ml-1 inline-flex items-center text-[11px] text-muted-foreground"
              title={`${row.fleet.spareFree} auxilio(s) vacío(s)`}
            >
              +{row.fleet.spareFree}
              <LifeBuoy className="ml-0.5 h-3 w-3" />
            </span>
          )}
        </td>
        <td className="px-2 py-2.5 sm:px-3">
          <span
            className={cn(
              "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1",
              c.badge
            )}
            title={c.hint}
          >
            {c.label}
            {row.shortage > 0 && (
              <span className="hidden sm:inline">{` · faltan ${row.shortage}`}</span>
            )}
          </span>
        </td>
        <td className="hidden px-2 py-2.5 text-muted-foreground sm:table-cell">
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
          />
        </td>
      </tr>
      {open && (
        <tr id={detailId} className="border-b bg-muted/20">
          <td colSpan={8} className="px-3 py-3">
            <SizeDetail row={row} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function SizeDetail({ row }: { row: TireStockSizeRow }) {
  const { data: tires = [], isLoading } = useTiresInStockBySize(
    row.sizeId,
    row.stock.total > 0
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr_1fr]">
      {/* Modelos */}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Modelos en stock
        </h3>
        {row.models.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin stock.</p>
        ) : (
          <ul className="space-y-1.5">
            {row.models.map((m) => (
              <li key={m.modelId} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{m.brand ?? "Sin marca"}</span>{" "}
                  <span className="text-muted-foreground">{m.name}</span>
                </span>
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{
                      width: `${Math.round((m.inStock / row.stock.total) * 100)}%`,
                    }}
                  />
                </div>
                <span className="w-6 text-right tabular-nums">{m.inStock}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Neumáticos */}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Neumáticos en stock
        </h3>
        {row.stock.total === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay neumáticos de esta medida en depósito.
          </p>
        ) : isLoading ? (
          <div className="space-y-1.5">
            {Array.from({ length: Math.min(row.stock.total, 4) }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto rounded-md border bg-background">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/60 text-left text-muted-foreground">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Serie</th>
                  <th className="px-2 py-1.5 font-medium">Modelo</th>
                  <th className="px-2 py-1.5 text-right font-medium">Km</th>
                  <th className="px-2 py-1.5 text-right font-medium">Recap.</th>
                  <th className="px-2 py-1.5 text-right font-medium">Ingreso</th>
                </tr>
              </thead>
              <tbody>
                {tires.map((t) => (
                  <tr key={t.id} className="border-t">
                    <td className="px-2 py-1.5">
                      <Link
                        href={`/tires/${t.id}`}
                        className="font-mono text-primary hover:underline"
                      >
                        {t.serialNumber}
                      </Link>
                    </td>
                    <td className="max-w-40 truncate px-2 py-1.5">
                      {[t.model?.brand?.name, t.model?.name]
                        .filter(Boolean)
                        .join(" ")}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {nf.format(t.totalKm ?? 0)}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {t.recapCount || "—"}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">
                      {new Date(t.createdAt).toLocaleDateString("es-AR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Dónde se necesita */}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Equipos con posiciones libres
        </h3>
        {row.fleet.positions === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ningún eje de la flota tiene esta medida definida.
          </p>
        ) : row.equipmentNeeding.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todas las posiciones de esta medida tienen neumático.
          </p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {row.equipmentNeeding.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/tires/assignments?equipmentId=${e.id}`}
                  className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted"
                >
                  <Truck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">
                      {e.name ?? `Equipo ${e.id}`}
                    </span>
                    {e.licensePlate && (
                      <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                        {e.licensePlate}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {e.free} libre{e.free > 1 ? "s" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
