// filepath: sae-frontend/app/companies/[id]/page.tsx
"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toaster";
import { useBreadcrumbLabel } from "@/components/layouts/breadcrumb-labels";
import { CompanyForm } from "@/components/companies/company-form";
import { CompanyCategoryCard } from "@/components/companies/company-category-card";
import { CompanyAddressesCard } from "@/components/companies/company-addresses-card";
import { CompanyContactsCard } from "@/components/companies/company-contacts-card";
import { useCompanyById, useUpdateCompany } from "@/lib/api/companies";
import { useBusinessCategories } from "@/lib/hooks/useCompanies";
import type { CompanyFormData } from "@/lib/validations/company";

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const n = Number(rawId);
  const validId = Number.isInteger(n) && n > 0;
  const id = validId ? n : 0;

  const companyQuery = useCompanyById(id);
  const company = companyQuery.data;
  const updateMutation = useUpdateCompany();
  const categoriesQuery = useBusinessCategories();

  useBreadcrumbLabel(`/companies/${rawId}`, company?.name);

  const defaultValues = useMemo(
    () =>
      company
        ? {
            cuit: company.cuit,
            name: company.name,
            businessName: company.businessName ?? undefined,
            information: company.information ?? undefined,
            businessCategoryId: company.businessCategoryId ?? undefined,
          }
        : undefined,
    [company],
  );

  if (validId && companyQuery.isLoading) return <CompanyDetailSkeleton />;

  if (!validId || !company) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Building2 className="size-10 text-muted-foreground" aria-hidden />
            <h1 className="text-lg font-semibold">Empresa no encontrada</h1>
                          <p className="max-w-sm text-sm text-muted-foreground">
                La empresa no existe, fue dada de baja, el enlace no es válido o no se pudo cargar.
              </p>
            <Button asChild variant="outline" className="mt-2">
              <Link href="/companies/list">
                <ArrowLeft aria-hidden />
                Volver a empresas
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const categories = ((categoriesQuery.data as any)?.data || []) as Array<{
    id: number;
    name: string;
  }>;
  const categoryName =
    company.businessCategory?.name ??
    categories.find((c) => c.id === company.businessCategoryId)?.name;
  const active = company.isActive !== false;
  const showBusinessName =
    !!company.businessName && company.businessName !== company.name;

  const handleSubmit = (data: CompanyFormData) => {
    updateMutation.mutate(
      { id, dto: data },
      {
        onSuccess: () =>
          toast({
            title: "Empresa actualizada",
            description: `"${data.name}" guardada.`,
            variant: "success",
          }),
        onError: (e: any) =>
          toast({
            title: "Error al guardar la empresa",
            description: e?.message || "Intentá nuevamente.",
            variant: "error",
          }),
      },
    );
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {company.name}
            </h1>
            {showBusinessName && (
              <p className="text-sm text-muted-foreground">
                {company.businessName}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-xs">
                <span className="sr-only">CUIT </span>
                {company.cuit}
              </span>
              <Badge variant={active ? "default" : "secondary"}>
                {active ? "Activa" : "Inactiva"}
              </Badge>
              {categoryName && <Badge variant="outline">{categoryName}</Badge>}
            </div>
          </div>
          <Button asChild variant="outline" className="shrink-0">
            <Link href="/companies/list">
              <ArrowLeft aria-hidden />
              Volver
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 lg:self-start">
          <CardHeader>
            <CardTitle>Datos de la empresa</CardTitle>
          </CardHeader>
          <CardContent>
            <fieldset disabled={!isAdmin} className="min-w-0">
            <CompanyForm
              key={company.updatedAt}
              onSubmit={handleSubmit}
              isLoading={updateMutation.isPending}
              defaultValues={defaultValues}
              isEdit
              onCancel={() => router.back()}
            />
            </fieldset>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <CompanyCategoryCard
            companyId={id}
            categoryId={company.businessCategoryId}
          />
          <CompanyAddressesCard companyId={id} />
          <CompanyContactsCard companyId={id} />
        </div>
      </div>
    </div>
  );
}

function CompanyDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy="true">
      <span className="sr-only">Cargando empresa…</span>
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 lg:col-span-2" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-32" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}
