// filepath: sae-frontend/components/layouts/company-switcher.tsx
"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MY_COMPANIES_KEY,
  invalidateAllExceptMyCompanies,
  useMyCompanies,
  useSetActiveCompany,
} from "@/lib/hooks/useActiveCompany";
import {
  getActiveCompanyId,
  onActiveCompanyReset,
  setActiveCompanyId,
} from "@/lib/api/active-company";

const ALL = "all";

/**
 * Selector de empresa activa de la barra superior. La elección vive en
 * `User.preferences` (backend) y se manda en `X-Company-Id` (ver
 * `lib/api/active-company.ts`). Al montar se reconcilia la caché local con la
 * API; si difiere, se actualiza y se refrescan las consultas.
 */
export function CompanySwitcher() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const query = useMyCompanies(status === "authenticated");
  const setActive = useSetActiveCompany(userId);

  const data = query.data;
  useEffect(() => {
    if (!data || !userId) return;
    if (getActiveCompanyId(userId) !== data.activeCompanyId) {
      setActiveCompanyId(userId, data.activeCompanyId);
      void invalidateAllExceptMyCompanies(queryClient);
    }
  }, [data, userId, queryClient]);

  // Si la API rechaza la empresa activa (403), `ApiClient` la resetea a
  // "Todas"; acá se actualizan los datos del selector y las consultas.
  useEffect(() => {
    onActiveCompanyReset(() => {
      queryClient.setQueryData(
        MY_COMPANIES_KEY,
        (old: typeof data) => (old ? { ...old, activeCompanyId: null } : old)
      );
      void invalidateAllExceptMyCompanies(queryClient);
    });
    return () => onActiveCompanyReset(null);
  }, [queryClient]);

  if (!data || data.companies.length === 0) return null;

  // Una sola empresa habilitada: se muestra sin desplegable.
  if (data.companies.length === 1) {
    const only = data.companies[0];
    return (
      <div
        className="flex items-center gap-2 text-sm text-laurel-700"
        title={only.name}
      >
        <Building2 className="w-4 h-4 shrink-0" />
        <span className="hidden max-w-40 truncate sm:inline">{only.name}</span>
      </div>
    );
  }

  const value = data.activeCompanyId ? String(data.activeCompanyId) : ALL;
  const label =
    data.companies.find((c) => c.id === data.activeCompanyId)?.name ??
    "Todas las empresas";

  return (
    <Select
      value={value}
      disabled={setActive.isPending}
      onValueChange={(v) => setActive.mutate(v === ALL ? null : Number(v))}
    >
      <SelectTrigger
        size="sm"
        aria-label="Empresa activa"
        title={`Empresa activa: ${label}`}
        className="gap-2 text-laurel-700"
      >
        <Building2 className="w-4 h-4 shrink-0" />
        <SelectValue>
          <span className="hidden max-w-40 truncate sm:inline">{label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={ALL}>Todas las empresas</SelectItem>
        {data.companies.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
