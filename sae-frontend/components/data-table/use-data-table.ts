// filepath: sae-frontend/components/data-table/use-data-table.ts
"use client";

import { useEffect, useState } from "react";
import {
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type Table,
  type VisibilityState,
} from "@tanstack/react-table";
import { includesTextFilter } from "./types";
import {
  useTableState,
  type TableState,
  type TableStateOptions,
} from "./use-table-state";

export interface UseDataTableOptions<TData> {
  data: TData[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<TData, any>[];
  /**
   * `client` (por defecto): `data` trae todos los registros y la tabla busca,
   * ordena y pagina en el navegador. Para catálogos cargados con `limit: 0`.
   *
   * `server`: `data` es la página actual. Pasá `rowCount` y consultá con
   * `state.serverParams`.
   */
  mode?: "client" | "server";
  /** Total de registros en el servidor (modo `server`). */
  rowCount?: number;
  /** Estado externo, p. ej. `useUrlTableState()`. Si falta, se crea uno en memoria. */
  state?: TableState;
  /** Orden, tamaño de página y filtros iniciales del estado en memoria. */
  initialState?: TableStateOptions;
  getRowId?: (row: TData, index: number) => string;
  /** Guarda en localStorage qué columnas están visibles. */
  storageKey?: string;
  initialColumnVisibility?: VisibilityState;
  enableRowSelection?: boolean;
}

export interface UseDataTableResult<TData> {
  table: Table<TData>;
  state: TableState;
}

const STORAGE_PREFIX = "sae.table.";

export function useDataTable<TData>({
  data,
  columns,
  mode = "client",
  rowCount,
  state: externalState,
  initialState,
  getRowId,
  storageKey,
  initialColumnVisibility = {},
  enableRowSelection = false,
}: UseDataTableOptions<TData>): UseDataTableResult<TData> {
  const internalState = useTableState(initialState);
  const state = externalState ?? internalState;
  const isServer = mode === "server";

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    initialColumnVisibility,
  );
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  // Visibilidad guardada: se lee después de montar para no romper la hidratación.
  // Se guarda recién después de leerla, para no pisarla con el valor inicial.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_PREFIX + storageKey);
      // Se combina con los valores iniciales: una columna nueva, ausente en lo
      // guardado, conserva su visibilidad por defecto.
      if (saved) {
        const parsed = JSON.parse(saved) as VisibilityState;
        setColumnVisibility((current) => ({ ...current, ...parsed }));
      }
    } catch {
      // localStorage no disponible o valor inválido: se usan los valores iniciales.
    }
    setLoadedKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || loadedKey !== storageKey) return;
    try {
      window.localStorage.setItem(
        STORAGE_PREFIX + storageKey,
        JSON.stringify(columnVisibility),
      );
    } catch {
      // Sin persistencia: no es un error para el usuario.
    }
  }, [storageKey, loadedKey, columnVisibility]);

  const table = useReactTable<TData>({
    data,
    columns,
    getRowId,
    state: {
      pagination: state.pagination,
      sorting: state.sorting,
      columnFilters: state.columnFilters,
      globalFilter: state.globalFilter,
      columnVisibility,
      rowSelection,
    },
    onPaginationChange: state.onPaginationChange,
    onSortingChange: state.onSortingChange,
    onColumnFiltersChange: state.onColumnFiltersChange,
    onGlobalFilterChange: state.onGlobalFilterChange,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    enableRowSelection,
    // El estado resetea la página al filtrar; no al refrescar datos después de
    // editar una fila.
    autoResetPageIndex: false,
    defaultColumn: { filterFn: includesTextFilter },
    globalFilterFn: includesTextFilter,
    getCoreRowModel: getCoreRowModel(),
    ...(isServer
      ? {
          manualPagination: true,
          manualSorting: true,
          manualFiltering: true,
          rowCount: rowCount ?? data.length,
        }
      : {
          getFilteredRowModel: getFilteredRowModel(),
          getSortedRowModel: getSortedRowModel(),
          getPaginationRowModel: getPaginationRowModel(),
          getFacetedRowModel: getFacetedRowModel(),
          getFacetedUniqueValues: getFacetedUniqueValues(),
        }),
  });

  // Si los datos se achican (borrado, filtro), no quedar en una página vacía.
  const pageCount = table.getPageCount();
  const { pageIndex } = state.pagination;
  useEffect(() => {
    if (pageCount > 0 && pageIndex >= pageCount) {
      table.setPageIndex(pageCount - 1);
    }
  }, [pageCount, pageIndex, table]);

  return { table, state };
}
