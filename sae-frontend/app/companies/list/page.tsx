"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  DataTableToolbar,
  toServerQuery,
  useDataTable,
  useUrlTableState,
} from "@/components/data-table";
import { EntityListLayout } from "@/components/entities/entity-list-layout";
import { CompaniesService } from "@/lib/api/companies/companies.service";
import { useBusinessCategories } from "@/lib/hooks";
import type { Company } from "@/lib/types/domain/company";
import { getCompanyColumns } from "./columns";

// Columna → parámetro del backend (GET /companies).
const QUERY_MAPPING = {
  filters: { businessCategory: "businessCategoryId", isOwn: "isOwn" },
};

function CompanyList() {
  const router = useRouter();
  const { data: categoriesResponse } = useBusinessCategories();

  const categoryOptions = useMemo(
    () =>
      (categoriesResponse?.data ?? [])
        .map((category) => ({ value: String(category.id), label: category.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [categoriesResponse?.data],
  );

  const columns = useMemo(
    () =>
      getCompanyColumns({
        onView: (company) => router.push(`/companies/${company.id}`),
        categoryOptions,
      }),
    [router, categoryOptions],
  );

  const state = useUrlTableState({
    initialSorting: [{ id: "name", desc: false }],
  });
  const query = toServerQuery(state.serverParams, QUERY_MAPPING);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["companies", "list", query],
    queryFn: () => CompaniesService.getAll(query),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<Company>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "companies",
    getRowId: (row) => String(row.id),
  });

  return (
    <EntityListLayout
      title="Empresas"
      description="Gestiona todas las empresas del sistema"
      actions={
        <Button asChild>
          <Link href="/companies/new">
            <Plus className="mr-2 h-4 w-4" />
            Nueva empresa
          </Link>
        </Button>
      }
    >
      <DataTable
        table={table}
        isLoading={isPending}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        onRowClick={(company) => router.push(`/companies/${company.id}`)}
        emptyMessage="Todavía no hay empresas."
        toolbar={
          <DataTableToolbar
            table={table}
            searchPlaceholder="Buscar por nombre, razón social, CUIT..."
          />
        }
      />
    </EntityListLayout>
  );
}

export default function CompaniesPage() {
  return (
    <Suspense>
      <CompanyList />
    </Suspense>
  );
}
