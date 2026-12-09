// filepath: sae-frontend/app/employees/categories/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EmployeeCategory } from "@/lib/types/domain/employee";
import { useEmployeeCategories } from "@/lib/hooks";
import { getEmployeeCategoryColumns } from "./columns";
import { EmployeeCategoryDialog } from "@/components/employees/employee-category-dialog";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function EmployeeCategoriesPage() {
  const { useGetAllNoLimit: useGetCategories } = useEmployeeCategories();
  const { data: categoriesData, isPending: isLoading, isFetching, error, refetch } =
    useGetCategories();
  const categories = useMemo(() => categoriesData?.data ?? [], [categoriesData]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<EmployeeCategory | null>(null);

  const columns = useMemo(
    () =>
      getEmployeeCategoryColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
      }),
    []
  );

  const { table } = useDataTable({
    data: categories,
    columns,
    storageKey: "employee-categories",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <>
      <EntityListLayout
        title="Categorías de empleados"
        description={`Gestión de categorías de empleados - ${filteredCount} categoría${filteredCount !== 1 ? "s" : ""
          }`}
        actions={
          <Button
            onClick={() => {
              setDialogMode("create");
              setSelected(null);
              setDialogOpen(true);
            }}
          >
            Nueva categoría
          </Button>
        }
      >

        <DataTable
          table={table}
          isLoading={isLoading}
          isFetching={isFetching}
          onRetry={() => refetch()}
          error={error}
          emptyMessage="Todavía no hay categorías."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar categoría..." />}
        />
      </EntityListLayout>


      <EmployeeCategoryDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        category={selected}
      />
    </>
  );
}
