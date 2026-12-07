// filepath: sae-frontend/components/tire/equipment-fleet-sidebar.tsx
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  LifeBuoy,
  PanelLeftClose,
  PanelLeftOpen,
  Ruler,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { EquipmentTireSummary } from "@/lib/types/domain/equipment";

export type FleetStatusFilter = "all" | "free" | "full" | "noSize" | "noSpare";

const STATUS_OPTIONS: Array<{ value: FleetStatusFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "free", label: "Libres" },
  { value: "full", label: "Completos" },
  { value: "noSize", label: "Sin medida" },
  { value: "noSpare", label: "Sin auxilio" },
];

const NO_TYPE = -1;

function matchesStatus(e: EquipmentTireSummary, status: FleetStatusFilter) {
  switch (status) {
    case "free":
      return e.positionCount > 0 && e.mountedCount < e.positionCount;
    case "full":
      return e.positionCount > 0 && e.mountedCount >= e.positionCount;
    case "noSize":
      return e.axlesWithoutSize > 0;
    case "noSpare":
      // Tiene posiciones de auxilio, pero alguna vacía
      return e.spareCount > 0 && e.spareMountedCount < e.spareCount;
    default:
      return true;
  }
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function searchText(e: EquipmentTireSummary) {
  return normalize(
    [
      e.name,
      e.licensePlate,
      e.internalCode,
      e.type?.name,
      e.model?.brand?.name,
      e.model?.name,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

interface Props {
  items: EquipmentTireSummary[];
  isLoading?: boolean;
  isError?: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
  includeWithoutAxles: boolean;
  onIncludeWithoutAxlesChange: (value: boolean) => void;
  collapsed: boolean;
  onCollapsedChange: (value: boolean) => void;
}

/**
 * Columna de la flota para la pantalla de asignaciones: búsqueda, filtros por
 * tipo y por estado de ocupación, y navegación con ↑/↓.
 */
export function EquipmentFleetSidebar({
  items,
  isLoading,
  isError,
  selectedId,
  onSelect,
  includeWithoutAxles,
  onIncludeWithoutAxlesChange,
  collapsed,
  onCollapsedChange,
}: Props) {
  const [search, setSearch] = useState("");
  const [typeId, setTypeId] = useState<number | null>(null);
  const [status, setStatus] = useState<FleetStatusFilter>("all");
  const listRef = useRef<HTMLDivElement>(null);

  // Búsqueda primero: los contadores de tipo reflejan lo que se buscó
  const searched = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return items;
    const terms = q.split(/\s+/);
    return items.filter((e) => {
      const text = searchText(e);
      return terms.every((t) => text.includes(t));
    });
  }, [items, search]);

  const typeCounts = useMemo(() => {
    const map = new Map<number, { id: number; name: string; count: number }>();
    for (const e of searched) {
      if (!matchesStatus(e, status)) continue;
      const id = e.type?.id ?? NO_TYPE;
      const entry = map.get(id) ?? {
        id,
        name: e.type?.name ?? "Sin tipo",
        count: 0,
      };
      entry.count++;
      map.set(id, entry);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [searched, status]);

  const statusCounts = useMemo(() => {
    const base = searched.filter(
      (e) => typeId == null || (e.type?.id ?? NO_TYPE) === typeId
    );
    return Object.fromEntries(
      STATUS_OPTIONS.map((o) => [
        o.value,
        base.filter((e) => matchesStatus(e, o.value)).length,
      ])
    ) as Record<FleetStatusFilter, number>;
  }, [searched, typeId]);

  const visible = useMemo(
    () =>
      searched.filter(
        (e) =>
          (typeId == null || (e.type?.id ?? NO_TYPE) === typeId) &&
          matchesStatus(e, status)
      ),
    [searched, typeId, status]
  );

  // Si el tipo elegido desaparece de la lista (por búsqueda), se libera
  useEffect(() => {
    if (typeId != null && !typeCounts.some((t) => t.id === typeId)) {
      setTypeId(null);
    }
  }, [typeCounts, typeId]);

  // Mantener visible el equipo elegido
  useEffect(() => {
    if (selectedId == null || collapsed) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-equipment-id="${selectedId}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId, collapsed, visible]);

  const onListKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!visible.length) return;
    event.preventDefault();
    const index = visible.findIndex((e) => e.id === selectedId);
    const next =
      event.key === "ArrowDown"
        ? Math.min(index + 1, visible.length - 1)
        : Math.max(index - 1, 0);
    const target = visible[index === -1 ? 0 : next];
    onSelect(target.id);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-equipment-id="${target.id}"]`)
      ?.focus();
  };

  const hasFilters = search !== "" || typeId != null || status !== "all";

  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center gap-2 rounded-lg border bg-card py-3 lg:sticky lg:top-4 lg:self-start">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => onCollapsedChange(false)}
          aria-label="Mostrar lista de equipos"
          title="Mostrar equipos"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </Button>
        <span className="text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]">
          {items.length} equipos
        </span>
      </aside>
    );
  }

  return (
    <aside className="flex w-full shrink-0 flex-col rounded-lg border bg-card md:w-72 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start">
      <div className="space-y-3 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Equipos{" "}
            <span className="font-normal text-muted-foreground">
              {visible.length}
              {visible.length !== items.length && ` de ${items.length}`}
            </span>
          </h2>
          <div className="flex items-center">
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setSearch("");
                  setTypeId(null);
                  setStatus("all");
                }}
              >
                Limpiar
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="hidden h-7 w-7 md:inline-flex"
              onClick={() => onCollapsedChange(true)}
              aria-label="Ocultar lista de equipos"
              title="Ocultar lista"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                onListKeyDown(e);
              } else if (e.key === "Escape") {
                setSearch("");
              }
            }}
            placeholder="Nombre, patente, código, modelo…"
            className="h-8 pl-8 pr-7 text-sm"
            aria-label="Buscar equipo"
          />
          {search && (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setSearch("")}
              aria-label="Borrar búsqueda"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Estado de ocupación */}
        <div
          className="grid grid-cols-5 gap-0.5 rounded-md bg-muted p-0.5"
          role="radiogroup"
          aria-label="Filtrar por estado"
        >
          {STATUS_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={status === o.value}
              onClick={() => setStatus(o.value)}
              className={cn(
                "rounded px-0.5 py-1 text-[10.5px] leading-tight transition-colors",
                status === o.value
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {o.label}
              <span className="block text-[10px] tabular-nums opacity-70">
                {statusCounts[o.value]}
              </span>
            </button>
          ))}
        </div>

        {/* Tipo de equipo */}
        {typeCounts.length > 1 && (
          <div
            className="flex max-h-24 flex-wrap gap-1 overflow-y-auto"
            aria-label="Filtrar por tipo"
          >
            {typeCounts.map((t) => {
              const active = typeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTypeId(active ? null : t.id)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                  )}
                >
                  {t.name}{" "}
                  <span className="tabular-nums opacity-70">{t.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Lista */}
      <div
        ref={listRef}
        className="max-h-[60vh] min-h-0 flex-1 overflow-y-auto p-1.5 lg:max-h-none"
        role="listbox"
        aria-label="Equipos"
        onKeyDown={onListKeyDown}
      >
        {isLoading ? (
          <div className="space-y-2 p-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : isError ? (
          <p className="p-3 text-sm text-destructive">
            No se pudo cargar la lista de equipos.
          </p>
        ) : visible.length === 0 ? (
          <p className="p-3 text-center text-sm text-muted-foreground">
            {items.length === 0
              ? "No hay equipos con ejes configurados."
              : "Ningún equipo coincide con los filtros."}
          </p>
        ) : (
          visible.map((e) => (
            <FleetItem
              key={e.id}
              equipment={e}
              selected={e.id === selectedId}
              onSelect={onSelect}
            />
          ))
        )}
      </div>

      <label className="flex cursor-pointer items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <Checkbox
          checked={includeWithoutAxles}
          onCheckedChange={(v) => onIncludeWithoutAxlesChange(v === true)}
        />
        Incluir equipos sin ejes
      </label>
    </aside>
  );
}

function FleetItem({
  equipment: e,
  selected,
  onSelect,
}: {
  equipment: EquipmentTireSummary;
  selected: boolean;
  onSelect: (id: number) => void;
}) {
  const hasAxles = e.axleCount > 0;
  const pct = e.positionCount
    ? Math.round((e.mountedCount / e.positionCount) * 100)
    : 0;
  const full = e.positionCount > 0 && e.mountedCount >= e.positionCount;
  const subtitle = [e.type?.name, e.model?.name].filter(Boolean).join(" · ");

  return (
    <div
      role="option"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      data-equipment-id={e.id}
      onClick={() => hasAxles && onSelect(e.id)}
      onKeyDown={(ev) => {
        if ((ev.key === "Enter" || ev.key === " ") && hasAxles) {
          ev.preventDefault();
          onSelect(e.id);
        }
      }}
      className={cn(
        "group mb-0.5 rounded-md border border-transparent px-2.5 py-2 outline-none transition-colors",
        hasAxles ? "cursor-pointer hover:bg-muted/60" : "opacity-70",
        selected && "border-primary/40 bg-primary/5 hover:bg-primary/10",
        "focus-visible:ring-2 focus-visible:ring-ring"
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">
          {e.name ?? `Equipo ${e.id}`}
        </span>
        {e.licensePlate && (
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
            {e.licensePlate}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
      )}

      {hasAxles ? (
        <div className="mt-1.5 flex items-center gap-2">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
            title={`${e.mountedCount} de ${e.positionCount} posiciones con neumático`}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all",
                full ? "bg-emerald-500" : "bg-sky-500"
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {e.mountedCount}/{e.positionCount}
          </span>
          {e.spareCount > 0 && (
            <span
              className={cn(
                "shrink-0",
                e.spareMountedCount < e.spareCount
                  ? "text-amber-600"
                  : "text-violet-500"
              )}
              title={`Auxilio ${e.spareMountedCount}/${e.spareCount}`}
              aria-label={`Auxilio ${e.spareMountedCount} de ${e.spareCount}`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
            </span>
          )}
          {e.axlesWithoutSize > 0 && (
            <span
              className="shrink-0 text-amber-600"
              title={`${e.axlesWithoutSize} eje(s) sin medida de neumático`}
              aria-label={`${e.axlesWithoutSize} eje(s) sin medida`}
            >
              <Ruler className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      ) : (
        <Link
          href={`/equipments/${e.id}/axle-configurator`}
          className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
          onClick={(ev) => ev.stopPropagation()}
        >
          <Settings2 className="h-3 w-3" />
          Sin ejes · configurar
        </Link>
      )}
    </div>
  );
}
