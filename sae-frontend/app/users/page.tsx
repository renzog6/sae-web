// filepath: sae-frontend/app/users/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { User } from "@/lib/types/domain/user";
import { Button } from "@/components/ui/button";

import { useUsers, useDeleteUser } from "@/lib/hooks";
import { Plus } from "lucide-react";
import { getUserColumns } from "./columns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/toaster";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function UsersPage() {
  const {
    data,
    isPending: loading,
    isFetching,
    error,
    refetch,
  } = useUsers({ limit: 0 });
  const { mutate: deleteUser, isPending: deleting } = useDeleteUser();
  const router = useRouter();
  const { toast } = useToast();

  // Extract data from standardized response
  const users = useMemo(() => data?.data ?? [], [data]);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  const handleEdit = (user: User) => {
    router.push(`/users/${user.id}`);
  };

  const handleDelete = (user: User) => {
    setUserToDelete(user);
    setConfirmOpen(true);
  };

  const columns = getUserColumns({
    onEdit: handleEdit,
    onDelete: handleDelete,
  });

  const { table } = useDataTable({
    data: users,
    columns,
    storageKey: "users",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <>
      <EntityListLayout
        title="Gestión de Usuarios"
        description={`Administra los usuarios del sistema - ${filteredCount} usuario${
          filteredCount !== 1 ? "s" : ""
        }`}
        actions={
          <Button variant="default" onClick={() => router.push("/users/new")}>
            <Plus className="w-4 h-4 mr-2" />
            Usuario
          </Button>
        }
      >

        <DataTable
          table={table}
          isLoading={loading}
          isFetching={isFetching}
          onRetry={() => refetch()}
          error={error}
          emptyMessage="Todavía no hay usuarios."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar usuario..." />}
        />
      </EntityListLayout>


      {/* Confirm delete dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar usuario</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que deseas eliminar el usuario "{userToDelete?.name}"?
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={() => {
                if (userToDelete) {
                  deleteUser(userToDelete.id, {
                    onSuccess: () => {
                      toast({
                        title: "Usuario eliminado",
                        description: `"${userToDelete.name}" eliminado correctamente.`,
                        variant: "success",
                      });
                    },
                    onError: (e: any) => {
                      toast({
                        title: "Error al eliminar usuario",
                        description: e?.message || "Intenta nuevamente.",
                        variant: "error",
                      });
                    },
                    onSettled: () => {
                      setConfirmOpen(false);
                      setUserToDelete(null);
                    },
                  });
                }
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
