// filepath: sae-frontend/app/equipments/transactions/[id]/edit/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EntityFormLayout } from "@/components/entities/entity-form-layout";
import {
  EquipmentTransactionForm,
  type EquipmentTransactionFormValues,
} from "@/components/forms/equipment-transaction-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useDeleteEquipmentTransaction,
  useEquipmentTransaction,
  useUpdateEquipmentTransaction,
} from "@/lib/hooks/useEquipmentTransactions";
import { CompaniesService } from "@/lib/api/companies";
import { EquipmentTransactionType, type Company } from "@/lib/types";
import { routes } from "@/lib/routes";
import { apiErrorMessage } from "@/lib/utils/api-error-handler";
import { equipmentTransactionUtils } from "@/lib/utils/equipment-transaction";
import { useBreadcrumbLabel } from "@/components/layouts/breadcrumb-labels";

export default function EditTransactionPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const [confirmDelete, setConfirmDelete] = useState(false);

  const transactionQuery = useEquipmentTransaction(id);
  const companiesQuery = useQuery({
    queryKey: ["companies", "list", { limit: 0 }],
    queryFn: () => CompaniesService.getAll({ limit: 0 }),
  });
  const { mutateAsync: updateTransaction, isPending } = useUpdateEquipmentTransaction();
  const { mutateAsync: deleteTransaction, isPending: isDeleting } =
    useDeleteEquipmentTransaction();

  const transaction = transactionQuery.data;
  const companies: Company[] = companiesQuery.data?.data ?? [];
  const backHref = routes.equipments.transactions.root;
  const label =
    transaction?.type === EquipmentTransactionType.SALE ? "venta" : "compra";
  // Breadcrumb: «Compra del 12/12/2026» en vez del id.
  useBreadcrumbLabel(
    `/equipments/transactions/${id}`,
    transaction
      ? `${label === "venta" ? "Venta" : "Compra"} del ${equipmentTransactionUtils.formatTransactionDate(transaction.transactionDate)}`
      : undefined,
  );

  const handleSubmit = async (data: EquipmentTransactionFormValues) => {
    // Mediodía local: la fecha no cambia de día al pasarla a UTC.
    const date = new Date(data.date);
    date.setHours(12, 0, 0, 0);
    try {
      await updateTransaction({
        id,
        data: {
          companyId: data.companyId,
          date: date.toISOString(),
          amount: data.amount,
          currency: data.currency,
          exchangeRate: data.exchangeRate ?? undefined,
          observation: data.observation?.trim() ?? "",
        },
      });
      toast.success(label === "venta" ? "Venta actualizada" : "Compra actualizada");
      router.push(backHref);
    } catch (error) {
      toast.error("No se pudieron guardar los cambios", {
        description: apiErrorMessage(error),
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteTransaction(id);
      toast.success(label === "venta" ? "Venta borrada" : "Compra borrada");
      setConfirmDelete(false);
      router.push(backHref);
    } catch (error) {
      toast.error("No se pudo borrar", { description: apiErrorMessage(error) });
    }
  };

  if (status !== "loading" && !isAdmin) {
    return (
      <Message
        text="Sólo un administrador puede editar compras y ventas."
        backHref={backHref}
      />
    );
  }

  if (transactionQuery.isError) {
    return (
      <Message
        text="La transacción no existe o no se pudo cargar."
        backHref={backHref}
      />
    );
  }

  if (!transaction) {
    return (
      <div className="space-y-4 p-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <EntityFormLayout
      title={label === "venta" ? "Editar venta" : "Editar compra"}
      description="Corregí la fecha, la empresa, el importe o la observación. El equivalente en pesos se recalcula."
      backHref={backHref}
    >
      <EquipmentTransactionForm
        transaction={transaction}
        equipments={[]}
        companies={companies}
        isLoadingOptions={companiesQuery.isPending}
        isPending={isPending}
        onSubmit={handleSubmit}
        onCancel={() => router.push(backHref)}
        footerStart={
          <div className="flex flex-col gap-1">
            <Button
              type="button"
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={!transaction.canDelete || isDeleting}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 aria-hidden />
              Borrar {label}
            </Button>
            {!transaction.canDelete && (
              <p className="text-xs text-muted-foreground">
                Sólo se puede borrar la última operación del equipo.
              </p>
            )}
          </div>
        }
      />

      <DeleteConfirmationDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`¿Borrar esta ${label}?`}
        description={
          label === "venta"
            ? "Se borra la venta y el equipo vuelve al estado que tenía antes de venderse. No se puede deshacer; las facturas del equipo no se borran."
            : "Se borra la compra y el equipo vuelve al estado que tenía antes de comprarse. No se puede deshacer; las facturas del equipo no se borran."
        }
        confirmText="Borrar"
        isLoading={isDeleting}
        onConfirm={handleDelete}
      />
    </EntityFormLayout>
  );
}

function Message({ text, backHref }: { text: string; backHref: string }) {
  return (
    <div className="p-4">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="font-medium">{text}</p>
          <Button asChild variant="outline">
            <Link href={backHref}>Volver</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
