// filepath: sae-frontend/components/data-table/use-table-state.ts
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  ColumnFiltersState,
  OnChangeFn,
  PaginationState,
  SortingState,
  Updater,
} from "@tanstack/react-table";

export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface TableStateOptions {
  initialPageSize?: number;
  initialSorting?: SortingState;
  initialColumnFilters?: ColumnFiltersState;
  /** Espera antes de enviar búsqueda y filtros al servidor. */
  debounceMs?: number;
}

/** Parámetros listos para un listado paginado del backend. */
export interface ServerTableParams {
  page: number;
  limit: number;
  q?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  filters: Record<string, string | string[]>;
}

export interface TableState {
  pagination: PaginationState;
  onPaginationChange: OnChangeFn<PaginationState>;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  columnFilters: ColumnFiltersState;
  onColumnFiltersChange: OnChangeFn<ColumnFiltersState>;
  globalFilter: string;
  onGlobalFilterChange: OnChangeFn<string>;
  /** Búsqueda, filtros, orden y página con debounce, para consultar al servidor. */
  serverParams: ServerTableParams;
  /** Hay búsqueda o filtros activos. */
  isFiltered: boolean;
  resetFilters: () => void;
}

interface InitialState {
  pagination: PaginationState;
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  globalFilter: string;
}

function resolve<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function"
    ? (updater as (old: T) => T)(previous)
    : updater;
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    if (delay <= 0) {
      setDebounced(value);
      return;
    }
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return delay <= 0 ? value : debounced;
}

function useTableStateCore(
  initial: InitialState,
  debounceMs: number,
): TableState {
  const [pagination, setPagination] = useState(initial.pagination);
  const [sorting, setSorting] = useState(initial.sorting);
  const [columnFilters, setColumnFilters] = useState(initial.columnFilters);
  const [globalFilter, setGlobalFilter] = useState(initial.globalFilter);

  // Cambiar búsqueda, filtros u orden vuelve a la primera página.
  const toFirstPage = useCallback(
    () =>
      setPagination((prev) =>
        prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 },
      ),
    [],
  );

  const onPaginationChange = useCallback<OnChangeFn<PaginationState>>(
    (updater) =>
      setPagination((prev) => {
        const next = resolve(updater, prev);
        // Cambiar el tamaño de página también vuelve a la primera.
        return next.pageSize !== prev.pageSize
          ? { ...next, pageIndex: 0 }
          : next;
      }),
    [],
  );
  const onSortingChange = useCallback<OnChangeFn<SortingState>>(
    (updater) => {
      setSorting((prev) => resolve(updater, prev));
      toFirstPage();
    },
    [toFirstPage],
  );
  const onColumnFiltersChange = useCallback<OnChangeFn<ColumnFiltersState>>(
    (updater) => {
      setColumnFilters((prev) => resolve(updater, prev));
      toFirstPage();
    },
    [toFirstPage],
  );
  const onGlobalFilterChange = useCallback<OnChangeFn<string>>(
    (updater) => {
      setGlobalFilter((prev) => String(resolve(updater, prev) ?? ""));
      toFirstPage();
    },
    [toFirstPage],
  );
  const resetFilters = useCallback(() => {
    setColumnFilters([]);
    setGlobalFilter("");
    toFirstPage();
  }, [toFirstPage]);

  const debouncedSearch = useDebounced(globalFilter, debounceMs);
  const debouncedFilters = useDebounced(columnFilters, debounceMs);

  const serverParams = useMemo<ServerTableParams>(() => {
    const filters: Record<string, string | string[]> = {};
    for (const { id, value } of debouncedFilters) {
      if (Array.isArray(value)) {
        if (value.length) filters[id] = value.map(String);
      } else if (value !== undefined && value !== null && value !== "") {
        filters[id] = String(value);
      }
    }
    const [sort] = sorting;
    const q = debouncedSearch.trim();
    return {
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      q: q || undefined,
      sortBy: sort?.id,
      sortOrder: sort ? (sort.desc ? "desc" : "asc") : undefined,
      filters,
    };
  }, [debouncedFilters, debouncedSearch, sorting, pagination]);

  return {
    pagination,
    onPaginationChange,
    sorting,
    onSortingChange,
    columnFilters,
    onColumnFiltersChange,
    globalFilter,
    onGlobalFilterChange,
    serverParams,
    isFiltered: globalFilter.trim() !== "" || columnFilters.length > 0,
    resetFilters,
  };
}

function defaults(options: TableStateOptions): InitialState {
  return {
    pagination: {
      pageIndex: 0,
      pageSize: options.initialPageSize ?? DEFAULT_PAGE_SIZE,
    },
    sorting: options.initialSorting ?? [],
    columnFilters: options.initialColumnFilters ?? [],
    globalFilter: "",
  };
}

/** Estado de una tabla en memoria. Se pierde al salir de la página. */
export function useTableState(options: TableStateOptions = {}): TableState {
  const [initial] = useState(() => defaults(options));
  return useTableStateCore(initial, options.debounceMs ?? 300);
}

// ---------------------------------------------------------------------------
// Estado en la URL
// ---------------------------------------------------------------------------

export interface UrlTableStateOptions extends TableStateOptions {
  /** Prefijo de los parámetros, para dos tablas en la misma página. */
  prefix?: string;
}

function readFromUrl(
  params: URLSearchParams,
  prefix: string,
  base: InitialState,
): InitialState {
  const key = (name: string) => `${prefix}${name}`;
  const page = Number(params.get(key("page")));
  const limit = Number(params.get(key("limit")));
  const sortParam = params.get(key("sort"));
  const sorting: SortingState = (sortParam ?? "")
    .split(",")
    .filter(Boolean)
    .map((part) => {
      const [id, dir] = part.split(".");
      return { id, desc: dir === "desc" };
    });
  const filterPrefix = key("f.");
  const columnFilters: ColumnFiltersState = [];
  params.forEach((value, name) => {
    if (!name.startsWith(filterPrefix) || value === "") return;
    const id = name.slice(filterPrefix.length);
    // Las listas (filtros de selección) se guardan como "[]a|b".
    columnFilters.push({
      id,
      value: value.startsWith("[]")
        ? value.slice(2).split("|").filter(Boolean)
        : value,
    });
  });
  return {
    pagination: {
      pageIndex: Number.isInteger(page) && page > 1 ? page - 1 : 0,
      pageSize:
        Number.isInteger(limit) && limit > 0 ? limit : base.pagination.pageSize,
    },
    sorting: sortParam === null ? base.sorting : sorting,
    // Sin parámetros de filtro se usan los iniciales; `f=0` indica que el
    // usuario los quitó (p. ej. "todos los estados" en vez de sólo activos).
    columnFilters:
      columnFilters.length || params.has(key("f"))
        ? columnFilters
        : base.columnFilters,
    globalFilter: params.get(key("q")) ?? "",
  };
}

function writeToUrl(
  state: Omit<InitialState, "pagination"> & { pagination: PaginationState },
  prefix: string,
  base: InitialState,
): string {
  const params = new URLSearchParams(window.location.search);
  const key = (name: string) => `${prefix}${name}`;
  for (const name of [...params.keys()]) {
    if (name.startsWith(key("f."))) params.delete(name);
  }
  const set = (name: string, value: string | null) =>
    value ? params.set(key(name), value) : params.delete(key(name));

  set("page", state.pagination.pageIndex > 0 ? String(state.pagination.pageIndex + 1) : null);
  set(
    "limit",
    state.pagination.pageSize !== base.pagination.pageSize
      ? String(state.pagination.pageSize)
      : null,
  );
  set("q", state.globalFilter.trim() || null);
  const encodeSort = (sorting: SortingState) =>
    sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",");
  // El orden por defecto no se escribe; quitar el orden sí ("sort=").
  const sort = encodeSort(state.sorting);
  if (sort === encodeSort(base.sorting)) params.delete(key("sort"));
  else params.set(key("sort"), sort);
  if (state.columnFilters.length === 0 && base.columnFilters.length > 0) {
    params.set(key("f"), "0");
  } else {
    params.delete(key("f"));
  }
  for (const { id, value } of state.columnFilters) {
    if (Array.isArray(value)) {
      if (value.length) params.set(key(`f.${id}`), `[]${value.join("|")}`);
    } else if (value !== undefined && value !== null && value !== "") {
      params.set(key(`f.${id}`), String(value));
    }
  }
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
}

/**
 * Estado de una tabla guardado en la URL (`?page=2&q=...&sort=name.asc`).
 * Volver atrás o compartir el enlace conserva la vista.
 *
 * Usa `useSearchParams`: el componente que lo llama debe estar dentro de un
 * `<Suspense>`, o el build de producción falla.
 */
export function useUrlTableState(
  options: UrlTableStateOptions = {},
): TableState {
  const searchParams = useSearchParams();
  const prefix = options.prefix ? `${options.prefix}.` : "";
  const [base] = useState(() => defaults(options));
  const [initial] = useState(() =>
    readFromUrl(new URLSearchParams(searchParams.toString()), prefix, base),
  );
  const state = useTableStateCore(initial, options.debounceMs ?? 300);

  const { pagination, sorting, columnFilters, globalFilter } = state;

  useEffect(() => {
    const next = writeToUrl(
      { pagination, sorting, columnFilters, globalFilter },
      prefix,
      base,
    );
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) {
      // replaceState no agrega entradas al historial y Next lo sincroniza
      // con useSearchParams.
      window.history.replaceState(window.history.state, "", next);
    }
  }, [pagination, sorting, columnFilters, globalFilter, prefix, base]);

  return state;
}
