// filepath: sae-frontend/app/companies/business-categories/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { BusinessCategory } from "@/lib/types/domain/company";
import {
  useBusinessCategories,
  useDeleteBusinessCategory,
  useRestoreBusinessCategory,
} from "@/lib/hooks";
import { getBusinessCategoryColumns } from "./columns";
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
import { BusinessCategoryDialog } from "@/components/categories/business-category-dialog";
import { useToast } from "@/components/ui/toaster";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function BusinessCategoriesPage() {
  const { toast } = useToast();

  const {
    data: categoriesResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useBusinessCategories();

  // Extract categories array from response
  const categories = useMemo(() => categoriesResponse?.data ?? [], [categoriesResponse]);

  const { mutate: deleteCategory, isPending: deleting } =
    useDeleteBusinessCategory();
  const { mutate: restoreCategory, isPending: restoring } =
    useRestoreBusinessCategory();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedCategory, setSelectedCategory] =
    useState<BusinessCategory | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmType, setConfirmType] = useState<"delete" | "restore">(
    "delete",
  );

  const columns = useMemo(
    () =>
      getBusinessCategoryColumns({
        onEdit: (category: BusinessCategory) => {
          setSelectedCategory(category);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        onDelete: (category: BusinessCategory) => {
          setSelectedCategory(category);
          setConfirmType("delete");
          setConfirmOpen(true);
        },
        onRestore: (category: BusinessCategory) => {
          setSelectedCategory(category);
          setConfirmType("restore");
          setConfirmOpen(true);
        },
      }),
    [],
  );

  // El filtro de estado ahora es la columna "Estado" (Activo/Inactivo).
  const { table } = useDataTable({
    data: categories,
    columns,
    storageKey: "business-categories",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <>
      <EntityListLayout
        title="Categorías"
        description="Gestiona todas las categorías del sistema"
        actions={
          <Button
            onClick={() => {
              setDialogMode("create");
              setSelectedCategory(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" />
            Nueva categoría
          </Button>
        }
      >
        <DataTable
          table={table}
          isLoading={isLoading}
          isFetching={isFetching}
          error={error}
          onRetry={() => refetch()}
          emptyMessage="Todavía no hay categorías."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar categoría..." />}
        />
      </EntityListLayout>

      {/* Category dialog (component) */}
      <BusinessCategoryDialog
        open={dialogOpen}
        onOpenChange={(open: boolean) => {
          setDialogOpen(open);
          if (!open) setSelectedCategory(null);
        }}
        mode={dialogMode}
        category={selectedCategory}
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
                ? `¿Seguro que deseas eliminar la categoría "${selectedCategory?.name}"?`
                : `¿Seguro que deseas restaurar la categoría "${selectedCategory?.name}"?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (selectedCategory) {
                  if (confirmType === "delete") {
                    deleteCategory(selectedCategory.id, {
                      onSuccess: () => {
                        toast({
                          title: "Categoría eliminada",
                          description: `"${selectedCategory.name}" eliminada.`,
                          variant: "success",
                        });
                      },
                      onError: (e: any) => {
                        toast({
                          title: "Error al eliminar categoría",
                          description: e?.message || "Intenta nuevamente.",
                          variant: "error",
                        });
                      },
                      onSettled: () => {
                        setConfirmOpen(false);
                        setSelectedCategory(null);
                      },
                    });
                  } else {
                    restoreCategory(selectedCategory.id, {
                      onSuccess: () => {
                        toast({
                          title: "Categoría restaurada",
                          description: `"${selectedCategory.name}" restaurada.`,
                          variant: "success",
                        });
                      },
                      onError: (e: any) => {
                        toast({
                          title: "Error al restaurar categoría",
                          description: e?.message || "Intenta nuevamente.",
                          variant: "error",
                        });
                      },
                      onSettled: () => {
                        setConfirmOpen(false);
                        setSelectedCategory(null);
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
