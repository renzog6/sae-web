// filepath: sae-frontend/components/data-table/data-table-view.tsx
"use client";

import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import {
  flexRender,
  type Cell,
  type Header,
  type Row,
  type Table as TableType,
} from "@tanstack/react-table";
import { AlertCircle, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DataTableColumnHeader } from "./data-table-column-header";
import { DataTablePagination } from "./data-table-pagination";

export interface DataTableProps<TData> {
  table: TableType<TData>;
  /** Barra superior, normalmente `<DataTableToolbar />`. */
  toolbar?: ReactNode;
  /** Primera carga: muestra filas esqueleto. */
  isLoading?: boolean;
  /** Recarga con datos ya visibles: muestra una barra fina arriba. */
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Mensaje cuando no hay registros y no hay filtros activos. */
  emptyMessage?: ReactNode;
  /** Clic o Enter en la fila; los botones y enlaces de la fila no lo disparan. */
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: Row<TData>) => string | undefined;
  /** Oculta la paginación (tablas cortas o con totales). */
  pagination?: boolean;
  pageSizeOptions?: readonly number[];
  /** Alto máximo del cuerpo con encabezado fijo, p. ej. "60vh". */
  maxHeight?: string;
  className?: string;
}

const ALIGN = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

function alignClass(align?: "left" | "center" | "right") {
  return align ? ALIGN[align] : undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "No se pudieron cargar los datos.";
}

const INTERACTIVE =
  "a,button,input,select,textarea,label,[role=menuitem],[role=checkbox],[data-row-click-ignore]";

function HeaderContent<TData>({ header }: { header: Header<TData, unknown> }) {
  if (header.isPlaceholder) return null;
  const def = header.column.columnDef.header;
  // Un header de texto se convierte en encabezado con orden.
  if (typeof def === "string") {
    return <DataTableColumnHeader column={header.column} title={def} />;
  }
  return <>{flexRender(def, header.getContext())}</>;
}

function BodyCell<TData>({ cell }: { cell: Cell<TData, unknown> }) {
  const meta = cell.column.columnDef.meta;
  return (
    <TableCell
      className={cn(
        "px-3 py-2",
        alignClass(meta?.align),
        meta?.align === "right" && "tabular-nums",
        meta?.cellClassName,
      )}
      style={
        cell.column.columnDef.size !== undefined
          ? { width: cell.column.getSize() }
          : undefined
      }
    >
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </TableCell>
  );
}

/**
 * Tabla estándar de SAE sobre TanStack Table. Se arma con `useDataTable` y,
 * opcionalmente, `DataTableToolbar`.
 */
export function DataTable<TData>({
  table,
  toolbar,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
  emptyMessage = "No hay registros.",
  onRowClick,
  rowClassName,
  pagination = true,
  pageSizeOptions,
  maxHeight,
  className,
}: DataTableProps<TData>) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length || 1;
  const { globalFilter, columnFilters } = table.getState();
  const isFiltered =
    String(globalFilter ?? "").trim() !== "" || columnFilters.length > 0;
  const hasFooter = table
    .getAllLeafColumns()
    .some((column) => column.columnDef.footer !== undefined);
  const headerFilterColumns = new Set(
    table
      .getVisibleLeafColumns()
      .filter((column) => {
        const filter = column.columnDef.meta?.filter;
        return (
          filter?.variant === "text" &&
          filter.placement === "header" &&
          column.getCanFilter()
        );
      })
      .map((column) => column.id),
  );
  const skeletonRows = Math.min(table.getState().pagination.pageSize, 10);

  const handleRowClick = (event: MouseEvent<HTMLTableRowElement>, row: Row<TData>) => {
    if (!onRowClick) return;
    if ((event.target as HTMLElement).closest(INTERACTIVE)) return;
    onRowClick(row.original);
  };
  const handleRowKey = (event: KeyboardEvent<HTMLTableRowElement>, row: Row<TData>) => {
    if (!onRowClick || event.target !== event.currentTarget) return;
    if (event.key === "Enter") onRowClick(row.original);
  };

  let body: ReactNode;
  if (error) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columnCount} className="h-32 text-center">
          <div className="flex flex-col items-center gap-2 text-destructive">
            <AlertCircle className="size-5" aria-hidden />
            <p className="text-sm">{errorMessage(error)}</p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Reintentar
              </Button>
            )}
          </div>
        </TableCell>
      </TableRow>
    );
  } else if (isLoading && rows.length === 0) {
    body = Array.from({ length: skeletonRows }, (_, i) => (
      <TableRow key={`skeleton-${i}`} className="hover:bg-transparent">
        {table.getVisibleLeafColumns().map((column) => (
          <TableCell key={column.id} className="px-3 py-2.5">
            <Skeleton className="h-4 w-full max-w-40" />
          </TableCell>
        ))}
      </TableRow>
    ));
  } else if (rows.length === 0) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columnCount} className="h-32 text-center">
          {isFiltered ? (
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <SearchX className="size-5" aria-hidden />
              <p className="text-sm">No hay resultados para la búsqueda o los filtros.</p>
              <Button
                variant="link"
                size="sm"
                onClick={() => {
                  table.setGlobalFilter("");
                  table.resetColumnFilters();
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          )}
        </TableCell>
      </TableRow>
    );
  } else {
    body = rows.map((row) => (
      <TableRow
        key={row.id}
        data-state={row.getIsSelected() ? "selected" : undefined}
        onClick={onRowClick ? (event) => handleRowClick(event, row) : undefined}
        onKeyDown={onRowClick ? (event) => handleRowKey(event, row) : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        className={cn(
          onRowClick &&
            "cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none",
          rowClassName?.(row),
        )}
      >
        {row.getVisibleCells().map((cell) => (
          <BodyCell key={cell.id} cell={cell} />
        ))}
      </TableRow>
    ));
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {toolbar}

      <div
        className="relative overflow-auto rounded-md border bg-card"
        style={maxHeight ? { maxHeight } : undefined}
        aria-busy={isLoading || isFetching}
      >
        {isFetching && rows.length > 0 && (
          <div
            className="absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse bg-primary"
            aria-hidden
          />
        )}
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur supports-[backdrop-filter]:bg-muted/60">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta;
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : undefined
                      }
                      className={cn(
                        "h-10 whitespace-nowrap px-3 text-xs font-medium text-muted-foreground",
                        alignClass(meta?.align),
                        meta?.headerClassName,
                      )}
                      style={
                        header.column.columnDef.size !== undefined
                          ? { width: header.getSize() }
                          : undefined
                      }
                    >
                      <HeaderContent header={header} />
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
            {headerFilterColumns.size > 0 && (
              <TableRow className="hover:bg-transparent">
                {table.getVisibleLeafColumns().map((column) => {
                  const filter = column.columnDef.meta?.filter;
                  const label =
                    column.columnDef.meta?.label ??
                    (typeof column.columnDef.header === "string"
                      ? column.columnDef.header
                      : column.id);
                  return (
                    <TableHead key={column.id} className="h-auto px-2 py-1.5">
                      {headerFilterColumns.has(column.id) &&
                        filter?.variant === "text" && (
                          <Input
                            value={
                              (column.getFilterValue() as string | undefined) ??
                              ""
                            }
                            onChange={(event) =>
                              column.setFilterValue(
                                event.target.value || undefined,
                              )
                            }
                            placeholder={filter.placeholder ?? "Filtrar..."}
                            aria-label={`Filtrar por ${label}`}
                            className="h-7 min-w-24 bg-background text-xs font-normal"
                          />
                        )}
                    </TableHead>
                  );
                })}
              </TableRow>
            )}
          </TableHeader>
          <TableBody>{body}</TableBody>
          {hasFooter && rows.length > 0 && !error && (
            <TableFooter>
              {table.getFooterGroups().map((footerGroup) => (
                <TableRow key={footerGroup.id}>
                  {footerGroup.headers.map((header) => {
                    const meta = header.column.columnDef.meta;
                    return (
                      <TableCell
                        key={header.id}
                        colSpan={header.colSpan}
                        className={cn(
                          "px-3 py-2 font-medium",
                          alignClass(meta?.align),
                          meta?.align === "right" && "tabular-nums",
                        )}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.footer,
                              header.getContext(),
                            )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableFooter>
          )}
        </Table>
      </div>

      {pagination && (
        <DataTablePagination table={table} pageSizeOptions={pageSizeOptions} />
      )}
    </div>
  );
}
