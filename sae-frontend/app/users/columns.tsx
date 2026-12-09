// filepath: sae-frontend/app/users/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Trash2 } from "lucide-react";
import type { User } from "@/lib/types/domain/user";
import { Badge } from "@/components/ui/badge";
import { getActionsColumn, inSelectionFilter } from "@/components/data-table";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  USER: "Usuario",
};

function formatDateTime(value?: string | null) {
  if (!value) return "Nunca";
  return new Date(value).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function getUserColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
}): ColumnDef<User>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    { accessorKey: "email", header: "Email" },
    {
      id: "role",
      accessorFn: (user) => ROLE_LABELS[user.role] ?? "Usuario",
      header: "Rol",
      filterFn: inSelectionFilter,
      meta: {
        filter: {
          variant: "select",
          options: Object.values(ROLE_LABELS).map((label) => ({ label, value: label })),
        },
      },
    },
    {
      accessorKey: "companyId",
      header: "Empresa",
      meta: { align: "right" },
    },
    {
      id: "status",
      accessorFn: (user) => (user.isActive ? "Activo" : "Inactivo"),
      header: "Estado",
      filterFn: inSelectionFilter,
      meta: {
        filter: {
          variant: "select",
          options: [
            { label: "Activo", value: "Activo" },
            { label: "Inactivo", value: "Inactivo" },
          ],
        },
      },
      cell: ({ row }) => (
        <Badge
          variant="outline"
          className={
            row.original.isActive
              ? "border-green-600/30 bg-green-500/10 text-green-700 dark:text-green-400"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }
        >
          {row.original.isActive ? "Activo" : "Inactivo"}
        </Badge>
      ),
    },
    {
      accessorKey: "lastLoginAt",
      header: "Último ingreso",
      cell: ({ row }) => formatDateTime(row.original.lastLoginAt),
    },
    {
      accessorKey: "createdAt",
      header: "Fecha de creación",
      cell: ({ row }) =>
        new Date(row.original.createdAt).toLocaleDateString("es-AR"),
    },
    getActionsColumn<User>(
      (user) => [
        { label: "Editar", icon: Pencil, onSelect: () => onEdit(user) },
        { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(user) },
      ],
      (user) => user.name,
    ),
  ];
}
