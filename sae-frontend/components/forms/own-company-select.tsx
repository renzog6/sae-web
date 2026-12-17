// filepath: sae-frontend/components/forms/own-company-select.tsx
"use client";

import { useCompanies } from "@/lib/hooks/useCompanies";

const selectClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

interface OwnCompanySelectProps {
  value: number | undefined | null;
  onChange: (companyId: number | undefined) => void;
  disabled?: boolean;
  /** Empresa actual del registro, por si ya no es propia (se muestra igual). */
  currentCompany?: { id: number; name: string } | null;
}

/** Selector nativo de empresas propias (`isOwn`), todas, sin paginar. */
export function OwnCompanySelect({
  value,
  onChange,
  disabled,
  currentCompany,
}: OwnCompanySelectProps) {
  const query = useCompanies({ take: 0, isOwn: true });
  const companies = ((query.data as { data?: unknown } | undefined)?.data ??
    []) as Array<{ id: number; name: string; businessName?: string | null }>;
  const extra =
    currentCompany && !companies.some((c) => c.id === currentCompany.id)
      ? currentCompany
      : null;

  return (
    <select
      className={selectClass}
      value={value ?? ""}
      disabled={disabled || query.isPending}
      onChange={(e) =>
        onChange(e.target.value ? Number(e.target.value) : undefined)
      }
    >
      <option value="">{query.isPending ? "Cargando..." : "Seleccionar..."}</option>
      {extra && <option value={extra.id}>{extra.name}</option>}
      {companies.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
