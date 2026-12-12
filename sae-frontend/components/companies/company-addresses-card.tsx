// filepath: sae-frontend/components/companies/company-addresses-card.tsx
"use client";

import { useMemo, useState } from "react";
import { MapPin, Pencil, Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toaster";
import { AddressDialog } from "@/components/addresses/address-dialog";
import { useAddresses } from "@/lib/hooks/useLocations";
import type { Address } from "@/lib/types/shared/location";

function streetLine(a: Address) {
  const street = [a.street, a.number].filter(Boolean).join(" ");
  const unit = [
    a.floor ? `Piso ${a.floor}` : "",
    a.apartment ? `Dpto. ${a.apartment}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return [a.reference, [street, unit].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
}

function cityLine(a: Address) {
  const city = [a.city?.name, a.city?.postalCode ? `(${a.city.postalCode})` : ""]
    .filter(Boolean)
    .join(" ");
  return [city, a.city?.province?.name].filter(Boolean).join(", ");
}

/** Direcciones de la empresa: listado, alta, edición y baja. */
export function CompanyAddressesCard({ companyId }: { companyId: number }) {
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const queryClient = useQueryClient();
  const hooks = useAddresses();
  const { data: addresses = [], isLoading } = hooks.useByCompany(companyId);
  const createMut = hooks.useCreate();
  const updateMut = hooks.useUpdate();
  const deleteMut = hooks.useDelete();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Address | undefined>(undefined);

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: ["addresses", "byCompany", companyId],
    });
  const options = (title: string) => ({
    onSuccess: () => {
      refresh();
      setOpen(false);
      toast({ title, variant: "success" as const });
    },
    onError: (e: any) =>
      toast({
        title: "No se pudo guardar la dirección",
        description: e?.message || "Intentá nuevamente.",
        variant: "error" as const,
      }),
  });

  const initial = useMemo(
    () =>
      editing
        ? {
            street: editing.street,
            number: editing.number,
            floor: editing.floor,
            apartment: editing.apartment,
            neighborhood: editing.neighborhood,
            reference: editing.reference,
            cityId: editing.cityId,
            personId: editing.personId ?? undefined,
            companyId: editing.companyId ?? undefined,
          }
        : undefined,
    [editing],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Direcciones</CardTitle>
        <CardAction>
          {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditing(undefined);
              setOpen(true);
            }}
          >
            <Plus aria-hidden />
            Agregar
          </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : addresses.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin direcciones.</p>
        ) : (
          <ul className="divide-y">
            {addresses.map((a) => (
              <li
                key={a.id}
                className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
              >
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{streetLine(a) || "Sin calle"}</p>
                  {cityLine(a) && (
                    <p className="text-muted-foreground">{cityLine(a)}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Editar dirección"
                  onClick={() => {
                    setEditing(a);
                    setOpen(true);
                  }}
                >
                  <Pencil aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <AddressDialog
        open={open}
        onOpenChange={(v) => {
          if (!v) setEditing(undefined);
          setOpen(v);
        }}
        initial={initial}
        onDelete={
          editing?.id
            ? () =>
                deleteMut.mutate(editing.id, options("Dirección eliminada"))
            : undefined
        }
        onSave={(data) => {
          if (editing?.id) {
            updateMut.mutate(
              { id: editing.id, dto: data },
              options("Dirección actualizada"),
            );
          } else {
            createMut.mutate(
              { ...data, companyId },
              options("Dirección agregada"),
            );
          }
        }}
      />
    </Card>
  );
}
