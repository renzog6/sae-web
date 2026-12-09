// filepath: sae-frontend/components/data-table/types.ts
import type { ComponentType } from "react";
import type { FilterFn, RowData } from "@tanstack/react-table";

/** Opción de un filtro de selección (estado, categoría, etc.). */
export interface DataTableOption {
  label: string;
  value: string;
  icon?: ComponentType<{ className?: string }>;
}

export type DataTableColumnFilter =
  | {
      variant: "text";
      placeholder?: string;
      /**
       * `toolbar` (por defecto): campo en la barra de herramientas.
       * `header`: campo debajo del encabezado de la columna, para listas con
       * muchos filtros de texto.
       */
      placement?: "toolbar" | "header";
    }
  | {
      variant: "select";
      options: DataTableOption[];
      title?: string;
      /** `false`: se elige una sola opción (el backend acepta un valor). */
      multiple?: boolean;
    };

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Nombre legible: menú de columnas y encabezado si `header` no es texto. */
    label?: string;
    /** Alineación de encabezado y celdas. Los números van a la derecha. */
    align?: "left" | "center" | "right";
    headerClassName?: string;
    cellClassName?: string;
    /** Filtro que la barra de herramientas muestra para esta columna. */
    filter?: DataTableColumnFilter;
  }
}

/** Quita tildes y pasa a minúsculas para comparar texto en español. */
export function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Filtro de texto que ignora mayúsculas y tildes. */
// FilterFn<any>: se usa en columnas de cualquier tipo de fila.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const includesTextFilter: FilterFn<any> = (
  row,
  columnId,
  filterValue,
) => {
  const needle = normalizeText(filterValue);
  if (!needle) return true;
  return normalizeText(row.getValue(columnId)).includes(needle);
};
includesTextFilter.autoRemove = (value) => !normalizeText(value);

/** Filtro de selección múltiple: el valor de la celda está entre los elegidos. */
// FilterFn<any>: se usa en columnas de cualquier tipo de fila.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const inSelectionFilter: FilterFn<any> = (
  row,
  columnId,
  filterValue,
) => {
  const selected = Array.isArray(filterValue) ? filterValue : [filterValue];
  if (selected.length === 0) return true;
  return selected.includes(String(row.getValue(columnId) ?? ""));
};
inSelectionFilter.autoRemove = (value) =>
  !value || (Array.isArray(value) && value.length === 0);
