// filepath: sae-frontend/app/settings/units/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

import { useUnits, useRestoreUnit } from "@/lib/hooks";
import { getUnitColumns } from "./columns";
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
import { UnitDialog } from "@/components/units/unit-dialog";
import { useToast } from "@/components/ui/toaster";
import { Unit } from "@/lib/types/shared/catalogs";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function UnitsPage() {
  const { toast } = useToast();


  const {
    data: unitsResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useUnits().useGetAllNoLimit();
  const units = useMemo(() => unitsResponse?.data ?? [], [unitsResponse]);

  const { mutate: deleteUnit, isPending: deleting } = useUnits().useDelete();
  const { mutate: restoreUnit, isPending: restoring } = useRestoreUnit();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);

  const columns = useMemo(
    () =>
      getUnitColumns({
        onEdit: (unit) => {
          setSelectedUnit(unit);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        onDelete: (unit) => {
          setSelectedUnit(unit);
          setConfirmOpen(true);
        },
        onRestore: (unit) => {
          setSelectedUnit(unit);
          setRestoreOpen(true);
        },
      }),
    []
  );

  // El filtro de estado ahora es la columna "Estado" (Activo/Inactivo).
  const { table } = useDataTable({
    data: units,
    columns,
    storageKey: "units",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <EntityListLayout
      title="Unidades"
      description="Gestiona todas las unidades del sistema"
      actions={
        <Button
          onClick={() => {
            setDialogMode("create");
            setSelectedUnit(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="w-4 h-4 mr-2" />
          Nueva unidad
        </Button>
      }
    >
      <DataTable
        table={table}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        emptyMessage="Todavía no hay unidades."
        toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar unidad..." />}
      />

      {/* Unit dialog (component) */}
      <UnitDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelectedUnit(null);
        }}
        mode={dialogMode}
        unit={selectedUnit}
      />

      {/* Confirm delete dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar eliminación</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que deseas eliminar la unidad "{selectedUnit?.name}"?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (selectedUnit) {
                  deleteUnit(selectedUnit.id, {
                    onSuccess: () => {
                      toast({
                        title: "Unidad eliminada",
                        description: `"${selectedUnit.name}" eliminada.`,
                        variant: "success",
                      });
                    },
                    onError: (e: any) => {
                      toast({
                        title: "Error al eliminar unidad",
                        description: e?.message || "Intenta nuevamente.",
                        variant: "error",
                      });
                    },
                    onSettled: () => {
                      setConfirmOpen(false);
                      setSelectedUnit(null);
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

      {/* Confirm restore dialog */}
      <AlertDialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar restauración</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que deseas restaurar la unidad "{selectedUnit?.name}"?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setRestoreOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (selectedUnit) {
                  restoreUnit(selectedUnit.id, {
                    onSuccess: () => {
                      toast({
                        title: "Unidad restaurada",
                        description: `"${selectedUnit.name}" restaurada.`,
                        variant: "success",
                      });
                    },
                    onError: (e: any) => {
                      toast({
                        title: "Error al restaurar unidad",
                        description: e?.message || "Intenta nuevamente.",
                        variant: "error",
                      });
                    },
                    onSettled: () => {
                      setRestoreOpen(false);
                      setSelectedUnit(null);
                    },
                  });
                }
              }}
            >
              Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EntityListLayout>
  );
}
