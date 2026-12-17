// filepath: sae-frontend/components/users/user-companies-card.tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useCompanies } from "@/lib/hooks/useCompanies";
import {
  useSetUserCompanies,
  useUserCompanies,
} from "@/lib/hooks/useActiveCompany";
import type { User } from "@/lib/types/domain/user";

/**
 * Empresas habilitadas de un usuario (sólo ADMIN la edita). Un ADMIN accede a
 * todas las empresas propias, así que no hay selector.
 */
export function UserCompaniesCard({ user }: { user: User }) {
  const isAdminUser = user.role === "ADMIN";
  const companiesQuery = useCompanies({ take: 0, isOwn: true });
  const enabledQuery = useUserCompanies(user.id);
  const save = useSetUserCompanies(user.id);
  const [selected, setSelected] = useState<number[]>([]);

  const ownCompanies =
    (
      companiesQuery.data as
        | { data?: Array<{ id: number; name: string }> }
        | undefined
    )?.data ?? [];

  const enabledIds = enabledQuery.data?.companies.map((c) => c.id);
  useEffect(() => {
    if (enabledIds) setSelected(enabledIds);
  }, [enabledQuery.data]);

  const toggle = (id: number, checked: boolean) =>
    setSelected((prev) =>
      checked ? [...prev, id] : prev.filter((x) => x !== id)
    );

  const missingDefault = !selected.includes(user.companyId);
  const invalid = selected.length === 0 || missingDefault;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Empresas habilitadas</CardTitle>
        <CardDescription>
          Empresas propias con las que puede trabajar el usuario.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isAdminUser ? (
          <p className="text-sm text-muted-foreground">
            Un administrador tiene acceso a todas las empresas propias.
          </p>
        ) : (
          <>
            <div className="space-y-2">
              {ownCompanies.map((c) => (
                <div key={c.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`user-company-${c.id}`}
                    checked={selected.includes(c.id)}
                    onCheckedChange={(v) => toggle(c.id, v === true)}
                  />
                  <Label htmlFor={`user-company-${c.id}`}>
                    {c.name}
                    {c.id === user.companyId ? " (por defecto)" : ""}
                  </Label>
                </div>
              ))}
            </div>
            {invalid && (
              <p className="text-sm text-destructive">
                Elegí al menos una empresa e incluí la empresa por defecto.
              </p>
            )}
            <Button
              type="button"
              disabled={invalid || save.isPending}
              onClick={() => save.mutate(selected)}
            >
              {save.isPending ? "Guardando..." : "Guardar empresas"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
