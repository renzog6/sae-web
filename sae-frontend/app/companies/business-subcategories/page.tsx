// filepath: sae-frontend/app/companies/business-subcategories/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { BusinessSubCategory } from "@/lib/types/domain/company";
import {
  useBusinessSubCategories,
  useDeleteBusinessSubCategory,
  useRestoreBusinessSubCategory,
} from "@/lib/hooks";
import { getBusinessSubcategoryColumns } from "./columns";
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
import { BusinessSubCategoryDialog } from "@/components/categories/business-subcategory-dialog";
import { useToast } from "@/components/ui/toaster";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function BusinessSubCategoriesPage() {
  const { toast } = useToast();

  const {
    data: subcategoriesResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useBusinessSubCategories();

  // Extract subcategories array from response
  const subcategories = useMemo(
    () => subcategoriesResponse?.data ?? [],
    [subcategoriesResponse],
  );
  const categoryOptions = useMemo(
    () =>
      Array.from(
        new Set(subcategories.map((s) => s.businessCategory?.name ?? "—")),
      )
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ label: name, value: name })),
    [subcategories],
  );

  const { mutate: deleteSubcategory, isPending: deleting } =
    useDeleteBusinessSubCategory();
  const { mutate: restoreSubcategory, isPending: restoring } =
    useRestoreBusinessSubCategory();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedSubcategory, setSelectedSubcategory] =
    useState<BusinessSubCategory | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmType, setConfirmType] = useState<"delete" | "restore">(
    "delete",
  );

  const columns = useMemo(
    () =>
      getBusinessSubcategoryColumns({
        onEdit: (subcategory: BusinessSubCategory) => {
          setSelectedSubcategory(subcategory);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        onDelete: (subcategory: BusinessSubCategory) => {
          setSelectedSubcategory(subcategory);
          setConfirmType("delete");
          setConfirmOpen(true);
        },
        onRestore: (subcategory: BusinessSubCategory) => {
          setSelectedSubcategory(subcategory);
          setConfirmType("restore");
          setConfirmOpen(true);
        },
        categoryOptions,
      }),
    [categoryOptions],
  );

  // El filtro de estado ahora es la columna "Estado" (Activo/Inactivo).
  const { table } = useDataTable({
    data: subcategories,
    columns,
    storageKey: "business-subcategories",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <>
      <EntityListLayout
        title="Subcategorías"
        description="Gestiona todas las subcategorías del sistema"
        actions={
          <Button
            onClick={() => {
              setDialogMode("create");
              setSelectedSubcategory(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" />
            Nueva subcategoría
          </Button>
        }
      >
        <DataTable
          table={table}
          isLoading={isLoading}
          isFetching={isFetching}
          error={error}
          onRetry={() => refetch()}
          emptyMessage="Todavía no hay subcategorías."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar subcategoría..." />}
        />
      </EntityListLayout>

      {/* Subcategory dialog (component) */}
      <BusinessSubCategoryDialog
        open={dialogOpen}
        onOpenChange={(open: boolean) => {
          setDialogOpen(open);
          if (!open) setSelectedSubcategory(null);
        }}
        mode={dialogMode}
        subcategory={selectedSubcategory}
      />

      {/* Confirm delete dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmType === "delete"
                ? "Confirmar eliminación"
                : "Confirmar restauración"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmType === "delete"
                ? `¿Seguro que deseas eliminar la subcategoría "${selectedSubcategory?.name}"?`
                : `¿Seguro que deseas restaurar la subcategoría "${selectedSubcategory?.name}"?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (selectedSubcategory) {
                  if (confirmType === "delete") {
                    deleteSubcategory(selectedSubcategory.id, {
                      onSuccess: () => {
                        toast({
                          title: "Subcategoría eliminada",
                          description: `"${selectedSubcategory.name}" eliminada.`,
                          variant: "success",
                        });
                      },
                      onError: (e: any) => {
                        toast({
                          title: "Error al eliminar subcategoría",
                          description: e?.message || "Intenta nuevamente.",
                          variant: "error",
                        });
                      },
                      onSettled: () => {
                        setConfirmOpen(false);
                        setSelectedSubcategory(null);
                      },
                    });
                  } else {
                    restoreSubcategory(selectedSubcategory.id, {
                      onSuccess: () => {
                        toast({
                          title: "Subcategoría restaurada",
                          description: `"${selectedSubcategory.name}" restaurada.`,
                          variant: "success",
                        });
                      },
                      onError: (e: any) => {
                        toast({
                          title: "Error al restaurar subcategoría",
                          description: e?.message || "Intenta nuevamente.",
                          variant: "error",
                        });
                      },
                      onSettled: () => {
                        setConfirmOpen(false);
                        setSelectedSubcategory(null);
                      },
                    });
                  }
                }
              }}
            >
              {confirmType === "delete" ? "Eliminar" : "Restaurar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
