// filepath: sae-frontend/app/equipments/transactions/new/page.tsx
"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { EntityFormLayout } from "@/components/entities/entity-form-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  EquipmentTransactionForm,
  type EquipmentTransactionFormValues,
} from "@/components/forms/equipment-transaction-form";
import {
  useCreateEquipmentTransaction,
  useEquipmentTransactions,
} from "@/lib/hooks/useEquipmentTransactions";
import { EquipmentsService } from "@/lib/api/equipments";
import { CompaniesService } from "@/lib/api/companies";
import { EquipmentTransactionType, type Company, type Equipment } from "@/lib/types";
import { routes } from "@/lib/routes";
import { apiErrorMessage } from "@/lib/utils/api-error-handler";

function NewTransaction() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  // Desde la ficha del equipo: ?type=SALE&equipmentId=12
  const typeParam = searchParams.get("type");
  const defaultType = Object.values(EquipmentTransactionType).includes(
    typeParam as EquipmentTransactionType,
  )
    ? (typeParam as EquipmentTransactionType)
    : EquipmentTransactionType.PURCHASE;
  const equipmentParam = Number(searchParams.get("equipmentId"));
  const defaultEquipmentId =
    Number.isInteger(equipmentParam) && equipmentParam > 0 ? equipmentParam : undefined;
  // Volver a la ficha si se llegó desde ahí; si no, al listado.
  const returnTo = defaultEquipmentId
    ? `/equipments/${defaultEquipmentId}/history?filter=transactions`
    : routes.equipments.transactions.root;

  const { mutateAsync: createTransaction, isPending } = useCreateEquipmentTransaction();

  const equipmentsQuery = useQuery({
    queryKey: ["equipments", "list", "all"],
    queryFn: () => EquipmentsService.getAllNoLimit(),
  });
  // Todas las operaciones: un equipo con compra (o venta) no se ofrece otra vez.
  const transactionsQuery = useEquipmentTransactions({ limit: 0 });
  const companiesQuery = useQuery({
    queryKey: ["companies", "list", { limit: 0 }],
    queryFn: () => CompaniesService.getAll({ limit: 0 }),
  });

  const equipments: Equipment[] = equipmentsQuery.data?.data ?? [];
  const companies: Company[] = companiesQuery.data?.data ?? [];
  const registeredTransactions = transactionsQuery.data?.data;

  const handleSubmit = async (data: EquipmentTransactionFormValues) => {
    // Mediodía local: la fecha no cambia de día al pasarla a UTC.
    const date = new Date(data.date);
    date.setHours(12, 0, 0, 0);
    try {
      await createTransaction({
        equipmentId: data.equipmentId,
        companyId: data.companyId,
        type: data.type,
        date: date.toISOString(),
        amount: data.amount,
        currency: data.currency,
        exchangeRate: data.exchangeRate ?? undefined,
        observation: data.observation?.trim() || undefined,
      });
      toast.success(
        data.type === EquipmentTransactionType.PURCHASE
          ? "Compra registrada"
          : "Venta registrada",
      );
      router.push(returnTo);
    } catch (error) {
      toast.error("No se pudo registrar la operación", {
        description: apiErrorMessage(error),
      });
    }
  };

  if (status !== "loading" && !isAdmin) {
    return (
      <div className="p-4">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="font-medium">Sólo un administrador puede registrar compras y ventas.</p>
            <Button asChild variant="outline">
              <Link href={returnTo}>Volver</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <EntityFormLayout
      title="Nueva transacción"
      description="Registrá la compra o la venta de un equipo. Al guardarla, el equipo pasa a activo o a vendido."
      backHref={returnTo}
    >
      <EquipmentTransactionForm
        defaultType={defaultType}
        defaultEquipmentId={defaultEquipmentId}
        equipments={equipments}
        registeredTransactions={registeredTransactions}
        companies={companies}
        isLoadingOptions={
          equipmentsQuery.isPending || companiesQuery.isPending || transactionsQuery.isPending
        }
        isPending={isPending}
        onSubmit={handleSubmit}
        onCancel={() => router.push(returnTo)}
      />
    </EntityFormLayout>
  );
}

export default function NewTransactionPage() {
  return (
    <Suspense>
      <NewTransaction />
    </Suspense>
  );
}
