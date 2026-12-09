// filepath: sae-frontend/components/data-table/index.ts
// API pública de la tabla estándar. Importar desde "@/components/data-table".
// `data-table.tsx`, `data-table-v2.tsx` y `pagination-bar.tsx` son las
// versiones anteriores y se eliminan al terminar la migración (PLAN-TABLAS.md).

export { DataTable, type DataTableProps } from "./data-table-view";
export { DataTableToolbar } from "./data-table-toolbar";
export { DataTableColumnHeader } from "./data-table-column-header";
export { DataTablePagination } from "./data-table-pagination";
export { DataTableFacetedFilter } from "./data-table-faceted-filter";
export {
  DataTableViewOptions,
  getColumnLabel,
} from "./data-table-view-options";
export {
  DataTableRowActions,
  getActionsColumn,
  type DataTableRowAction,
} from "./data-table-row-actions";
export { getSelectionColumn } from "./selection-column";
export {
  useDataTable,
  type UseDataTableOptions,
  type UseDataTableResult,
} from "./use-data-table";
export {
  useTableState,
  useUrlTableState,
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  type TableState,
  type TableStateOptions,
  type UrlTableStateOptions,
  type ServerTableParams,
} from "./use-table-state";
export {
  includesTextFilter,
  inSelectionFilter,
  normalizeText,
  type DataTableOption,
  type DataTableColumnFilter,
} from "./types";
export {
  getActiveStatusColumn,
  ACTIVE_STATUS_OPTIONS,
  headerTextFilter,
  optionsFromLabels,
} from "./common-columns";
export {
  toServerQuery,
  type ServerQuery,
  type ServerQueryMapping,
} from "./server-query";
