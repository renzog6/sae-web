// filepath: sae-frontend/components/data-table/data-table-toolbar.tsx
"use client";

import type { ReactNode } from "react";
import type { Table } from "@tanstack/react-table";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DataTableFacetedFilter } from "./data-table-faceted-filter";
import { DataTableViewOptions, getColumnLabel } from "./data-table-view-options";

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  /** Texto del buscador. `false` lo oculta. */
  searchPlaceholder?: string | false;
  /** Filtros propios de la página, a la izquierda (después de los automáticos). */
  filters?: ReactNode;
  /** Acciones a la derecha: exportar, nuevo, etc. */
  actions?: ReactNode;
  /** Muestra el menú de columnas. */
  viewOptions?: boolean;
  className?: string;
}

/**
 * Barra de la tabla: buscador, un filtro por cada columna con
 * `meta.filter`, botón para limpiar, acciones y menú de columnas.
 */
export function DataTableToolbar<TData>({
  table,
  searchPlaceholder = "Buscar...",
  filters,
  actions,
  viewOptions = true,
  className,
}: DataTableToolbarProps<TData>) {
  const { globalFilter, columnFilters } = table.getState();
  const search = String(globalFilter ?? "");
  const isFiltered = search.trim() !== "" || columnFilters.length > 0;

  const filterColumns = table
    .getAllLeafColumns()
    .filter((column) => {
      const filter = column.columnDef.meta?.filter;
      if (!filter || !column.getCanFilter()) return false;
      // Los filtros de texto en el encabezado los dibuja DataTable.
      return !(filter.variant === "text" && filter.placement === "header");
    });

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {searchPlaceholder !== false && (
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => table.setGlobalFilter(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-8 pl-8"
            />
          </div>
        )}

        {filterColumns.map((column) => {
          const filter = column.columnDef.meta!.filter!;
          const title =
            filter.variant === "select" && filter.title
              ? filter.title
              : getColumnLabel(column);
          if (filter.variant === "select") {
            return (
              <DataTableFacetedFilter
                key={column.id}
                column={column}
                title={title}
                options={filter.options}
                multiple={filter.multiple}
              />
            );
          }
          return (
            <Input
              key={column.id}
              value={(column.getFilterValue() as string | undefined) ?? ""}
              onChange={(event) =>
                column.setFilterValue(event.target.value || undefined)
              }
              placeholder={filter.placeholder ?? title}
              aria-label={title}
              className="h-8 w-full sm:w-40"
            />
          );
        })}

        {filters}

        {isFiltered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              table.setGlobalFilter("");
              table.resetColumnFilters();
            }}
          >
            Limpiar
            <X />
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {actions}
        {viewOptions && <DataTableViewOptions table={table} />}
      </div>
    </div>
  );
}
