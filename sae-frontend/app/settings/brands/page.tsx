// filepath: sae-frontend/app/settings/brands/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { Brand } from "@/lib/types/shared/catalogs";
import { useBrands } from "@/lib/hooks";
import { getBrandColumns } from "./columns";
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
import { BrandDialog } from "@/components/brands/brand-dialog";
import { useToast } from "@/components/ui/toaster";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function BrandsPage() {
  const { toast } = useToast();

  // Catálogo completo: búsqueda y paginación en el navegador sobre todas las marcas.
  const {
    data: brandsResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useBrands().useGetAllNoLimit();

  const { mutate: deleteBrand, isPending: deleting } = useBrands().useDelete();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const brands = useMemo(() => brandsResponse?.data ?? [], [brandsResponse]);

  const columns = useMemo(
    () =>
      getBrandColumns({
        onEdit: (brand) => {
          setSelectedBrand(brand);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        onDelete: (brand) => {
          setSelectedBrand(brand);
          setConfirmOpen(true);
        },
      }),
    [deleteBrand]
  );

  const { table } = useDataTable({
    data: brands,
    columns,
    storageKey: "brands",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <EntityListLayout
        title="Marcas"
        description="Gestiona todas las marcas del sistema"
        actions={
          <Button
            onClick={() => {
              setDialogMode("create");
              setSelectedBrand(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" />
            Nueva marca
          </Button>
        }
      >
        <DataTable
          table={table}
          isLoading={isLoading}
          isFetching={isFetching}
          error={error}
          onRetry={() => refetch()}
          emptyMessage="Todavía no hay marcas."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar marca..." />}
        />
      </EntityListLayout>

      {/* Brand dialog (component) */}
      <BrandDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelectedBrand(null);
        }}
        mode={dialogMode}
        brand={selectedBrand}
      />

      {/* Confirm delete dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar eliminación</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que deseas eliminar la marca "{selectedBrand?.name}"?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (selectedBrand) {
                  deleteBrand(selectedBrand.id, {
                    onSuccess: () => {
                      toast({
                        title: "Marca eliminada",
                        description: `"${selectedBrand.name}" eliminada.`,
                        variant: "success",
                      });
                    },
                    onError: (e: any) => {
                      toast({
                        title: "Error al eliminar marca",
                        description: e?.message || "Intenta nuevamente.",
                        variant: "error",
                      });
                    },
                    onSettled: () => {
                      setConfirmOpen(false);
                      setSelectedBrand(null);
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
    </div>
  );
}
