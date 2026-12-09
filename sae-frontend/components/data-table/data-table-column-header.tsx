// filepath: sae-frontend/components/data-table/data-table-column-header.tsx
"use client";

import type { Column } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface DataTableColumnHeaderProps<TData, TValue> {
  column: Column<TData, TValue>;
  title: string;
  className?: string;
}

/** Encabezado con orden: clic alterna ascendente, descendente y sin orden. */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  const align = column.columnDef.meta?.align;

  if (!column.getCanSort()) {
    return <span className={className}>{title}</span>;
  }

  const sorted = column.getIsSorted();
  const Icon =
    sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;
  const label =
    sorted === "asc"
      ? `${title}: orden ascendente`
      : sorted === "desc"
        ? `${title}: orden descendente`
        : `${title}: ordenar`;

  return (
    <button
      type="button"
      onClick={column.getToggleSortingHandler()}
      aria-label={label}
      title={label}
      className={cn(
        "group -mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        align === "right" && "flex-row-reverse",
        className,
      )}
    >
      <span>{title}</span>
      <Icon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0",
          sorted
            ? "text-foreground"
            : "text-muted-foreground/50 group-hover:text-muted-foreground",
        )}
      />
    </button>
  );
}
