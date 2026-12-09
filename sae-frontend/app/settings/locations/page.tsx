// filepath: sae-frontend/app/settings/locations/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { City } from "@/lib/types/shared/location";
import { useCities } from "@/lib/hooks";
import { CityDialog } from "@/components/locations/city-dialog";
import { getCityColumns } from "./columns";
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
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function LocationsPage() {
  const { useGetAllNoLimit, useDelete } = useCities();
  const citiesQuery = useGetAllNoLimit();
  const { data: citiesResponse, isPending: isLoading, isFetching, error, refetch } =
    citiesQuery;
  const cities = useMemo(() => citiesResponse?.data ?? [], [citiesResponse]);
  const provinceOptions = useMemo(
    () =>
      Array.from(
        new Set(cities.map((c) => c.province?.name ?? String(c.provinceId))),
      )
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ label: name, value: name })),
    [cities],
  );
  const { mutate: deleteCity, isPending: deleting } = useDelete();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedCity, setSelectedCity] = useState<City | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cityToDelete, setCityToDelete] = useState<City | null>(null);

  const handleAdd = () => {
    setSelectedCity(null);
    setDialogMode("create");
    setDialogOpen(true);
  };

  const handleEdit = (city: City) => {
    setSelectedCity(city);
    setDialogMode("edit");
    setDialogOpen(true);
  };

  const handleDelete = (city: City) => {
    setCityToDelete(city);
    setConfirmOpen(true);
  };

  const columns = getCityColumns({
    onEdit: handleEdit,
    onDelete: handleDelete,
    provinceOptions,
  });

  const { table } = useDataTable({
    data: cities,
    columns,
    storageKey: "cities",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <EntityListLayout
      title="Localidades"
      description="Gestiona todas las localidades del sistema"
      actions={
        <Button onClick={handleAdd}>
          <Plus className="w-4 h-4 mr-2" />
          Nueva localidad
        </Button>
      }
    >
      <DataTable
        table={table}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        emptyMessage="Todavía no hay localidades."
        toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar localidad..." />}
      />

      <CityDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        city={selectedCity}
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar ciudad</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que quieres eliminar la ciudad "{cityToDelete?.name}"?
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={() => {
                if (cityToDelete) {
                  deleteCity(cityToDelete.id, {
                    onSettled: () => setConfirmOpen(false),
                  });
                }
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EntityListLayout>
  );
}
