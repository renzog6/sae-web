// filepath: sae-frontend/components/companies/company-business-categories-card.tsx
"use client";

import { useState } from "react";
import { Pencil, Tag } from "lucide-react";
import { useSession } from "next-auth/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toaster";
import { useUpdateCompany } from "@/lib/api/companies";
import { BusinessCategoryMultiSelect } from "./business-category-multi-select";

interface CompanyBusinessCategoriesCardProps {
  companyId: number;
  categories: Array<{ id: number; name: string }>;
}

/** Rubros de la empresa: verlos y, para ADMIN, editarlos. */
export function CompanyBusinessCategoriesCard({
  companyId,
  categories,
}: CompanyBusinessCategoriesCardProps) {
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const updateMutation = useUpdateCompany();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);

  function save() {
    updateMutation.mutate(
      { id: companyId, dto: { businessCategoryIds: selected } },
      {
        onSuccess: () => {
          toast({ title: "Rubros actualizados", variant: "success" });
          setEditing(false);
        },
        onError: (e: any) =>
          toast({
            title: "No se pudieron actualizar los rubros",
            description: e?.message || "Intentá nuevamente.",
            variant: "error",
          }),
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rubros</CardTitle>
        <CardAction>
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelected(categories.map((c) => c.id));
                setEditing((v) => !v);
              }}
            >
              {editing ? (
                "Cancelar"
              ) : (
                <>
                  <Pencil aria-hidden />
                  Editar
                </>
              )}
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {isAdmin && editing ? (
          <>
            <BusinessCategoryMultiSelect
              value={selected}
              onChange={setSelected}
              disabled={updateMutation.isPending}
            />
            <Button disabled={updateMutation.isPending} onClick={save}>
              {updateMutation.isPending ? "Guardando..." : "Guardar"}
            </Button>
          </>
        ) : categories.length ? (
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <Badge key={c.id} variant="secondary" className="gap-1.5">
                <Tag className="size-3" aria-hidden />
                {c.name}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sin rubros asignados.</p>
        )}
      </CardContent>
    </Card>
  );
}
