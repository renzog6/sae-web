// filepath: sae-frontend/app/equipments/categories/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { EquipmentCategory } from "@/lib/types/domain/equipment";
import { useEquipmentCategories } from "@/lib/hooks/useEquipments";
import { getEquipmentCategoryColumns } from "./columns";
import { EquipmentCategoryDialog } from "@/components/equipment/equipment-category-dialog";

export default function EquipmentCategoriesPage() {
  const { useGetAll } = useEquipmentCategories();
  const {
    data: categoriesResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useGetAll();
  const categories: EquipmentCategory[] = useMemo(
    () => categoriesResponse?.data ?? [],
    [categoriesResponse],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<EquipmentCategory | null>(null);

  const columns = useMemo(
    () =>
      getEquipmentCategoryColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
      }),
    [],
  );

  const { table } = useDataTable({
    data: categories,
    columns,
    storageKey: "equipment-categories",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Categorías de equipos</CardTitle>
            <Button
              onClick={() => {
                setDialogMode("create");
                setSelected(null);
                setDialogOpen(true);
              }}
            >
              Nueva categoría
            </Button>
          </div>
          <CardDescription>
            {filteredCount} categor{filteredCount !== 1 ? "ías" : "ía"} de
            equipo{filteredCount !== 1 ? "s" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            table={table}
            isLoading={isLoading}
            isFetching={isFetching}
            onRetry={() => refetch()}
            error={error}
            emptyMessage="Todavía no hay categorías."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar categoría..." />}
          />
        </CardContent>
      </Card>

      <EquipmentCategoryDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        category={selected}
      />
    </div>
  );
}
