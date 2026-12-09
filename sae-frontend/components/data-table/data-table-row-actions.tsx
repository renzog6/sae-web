// filepath: sae-frontend/components/data-table/data-table-row-actions.tsx
"use client";

import type { ComponentType } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface DataTableRowAction {
  label: string;
  onSelect: () => void;
  icon?: ComponentType<{ className?: string }>;
  /** Las acciones destructivas van al final, separadas y en rojo. */
  destructive?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}

interface DataTableRowActionsProps {
  actions: DataTableRowAction[];
  /** Texto para lectores de pantalla, p. ej. "Acciones de Juan Pérez". */
  label?: string;
}

/** Menú de tres puntos con las acciones de una fila. */
export function DataTableRowActions({
  actions,
  label = "Acciones",
}: DataTableRowActionsProps) {
  const visible = actions.filter((action) => !action.hidden);
  if (visible.length === 0) return null;

  const regular = visible.filter((action) => !action.destructive);
  const destructive = visible.filter((action) => action.destructive);

  const renderItem = (action: DataTableRowAction) => (
    <DropdownMenuItem
      key={action.label}
      variant={action.destructive ? "destructive" : "default"}
      disabled={action.disabled}
      onSelect={action.onSelect}
    >
      {action.icon && <action.icon />}
      {action.label}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          data-row-click-ignore
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {regular.map(renderItem)}
        {regular.length > 0 && destructive.length > 0 && (
          <DropdownMenuSeparator />
        )}
        {destructive.map(renderItem)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Columna de acciones estándar: a la derecha, sin orden ni ocultar.
 * `getActions` arma las acciones de cada fila; `getLabel` nombra la fila para
 * lectores de pantalla.
 */
export function getActionsColumn<TData>(
  getActions: (row: TData) => DataTableRowAction[],
  getLabel?: (row: TData) => string,
): ColumnDef<TData> {
  return {
    id: "actions",
    size: 56,
    enableSorting: false,
    enableHiding: false,
    header: () => <span className="sr-only">Acciones</span>,
    meta: { align: "right" },
    cell: ({ row }) => (
      <DataTableRowActions
        actions={getActions(row.original)}
        label={getLabel ? `Acciones de ${getLabel(row.original)}` : "Acciones"}
      />
    ),
  };
}
