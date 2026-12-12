// filepath: sae-frontend/components/companies/company-category-card.tsx
"use client";

import { useState } from "react";
import { Pencil, Tag, X } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useToast } from "@/components/ui/toaster";
import { useBusinessCategories } from "@/lib/hooks/useCompanies";
import { useUpdateCompany } from "@/lib/api/companies";

const NONE = "none";

interface CompanyCategoryCardProps {
  companyId: number;
  categoryId?: number | null;
}

/** Rubro de la empresa: ver, cambiar y quitar. */
export function CompanyCategoryCard({
  companyId,
  categoryId,
}: CompanyCategoryCardProps) {
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const categoriesQuery = useBusinessCategories();
  const updateMutation = useUpdateCompany();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string>(NONE);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const categories = ((categoriesQuery.data as any)?.data || []) as Array<{
    id: number;
    name: string;
  }>;
  const current = categories.find((c) => c.id === categoryId);

  function save(newId: number | null, onDone: () => void) {
    updateMutation.mutate(
      { id: companyId, dto: { businessCategoryId: newId } },
      {
        onSuccess: () => {
          toast({
            title: newId ? "Rubro actualizado" : "Rubro quitado",
            variant: "success",
          });
          onDone();
        },
        onError: (e: any) =>
          toast({
            title: "No se pudo actualizar el rubro",
            description: e?.message || "Intentá nuevamente.",
            variant: "error",
          }),
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rubro</CardTitle>
        <CardAction>
          {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            disabled={categoriesQuery.isLoading}
            onClick={() => {
              setSelected(categoryId ? String(categoryId) : NONE);
              setEditing((v) => !v);
            }}
          >
            {editing ? (
              "Cancelar"
            ) : (
              <>
                <Pencil aria-hidden />
                {categoryId ? "Cambiar" : "Asignar"}
              </>
            )}
          </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {categoryId ? (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1.5">
              <Tag className="size-3" aria-hidden />
              {current?.name ?? `Rubro #${categoryId}`}
            </Badge>
            {isAdmin && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar rubro"
              onClick={() => setConfirmOpen(true)}
            >
              <X aria-hidden />
            </Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sin rubro asignado.</p>
        )}

        {isAdmin && editing && (
          <div className="flex items-center gap-2">
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="min-w-0 flex-1" aria-label="Rubro">
                <SelectValue placeholder="Seleccioná un rubro" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin rubro</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              disabled={updateMutation.isPending}
              onClick={() =>
                save(selected === NONE ? null : Number(selected), () =>
                  setEditing(false),
                )
              }
            >
              {updateMutation.isPending ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitar rubro</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Seguro que querés quitar el rubro actual de la empresa?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                e.preventDefault();
                save(null, () => setConfirmOpen(false));
              }}
            >
              Quitar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
