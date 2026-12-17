// filepath: sae-frontend/lib/hooks/useActiveCompany.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { UsersService } from "@/lib/api/users/users.service";
import { setActiveCompanyId } from "@/lib/api/active-company";

/** Clave de las empresas habilitadas del usuario actual. */
export const MY_COMPANIES_KEY = ["me-companies"] as const;

/** Invalida todo salvo las empresas habilitadas (evita un bucle). */
export function invalidateAllExceptMyCompanies(
  queryClient: ReturnType<typeof useQueryClient>
) {
  return queryClient.invalidateQueries({
    predicate: (query) => query.queryKey[0] !== MY_COMPANIES_KEY[0],
  });
}

/** Empresas habilitadas del usuario actual y su empresa activa guardada. */
export function useMyCompanies(enabled = true) {
  return useQuery({
    queryKey: MY_COMPANIES_KEY,
    queryFn: () => UsersService.getMyCompanies(),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Empresa que se precarga en las altas: la activa o, con "Todas", la empresa
 * por defecto del usuario. `undefined` mientras se cargan los datos.
 */
export function useDefaultCompanyId(): number | undefined {
  const { status } = useSession();
  const { data } = useMyCompanies(status === "authenticated");
  return data ? (data.activeCompanyId ?? data.defaultCompanyId) : undefined;
}

/** Cambia la empresa activa (null = "Todas") y refresca todas las consultas. */
export function useSetActiveCompany(userId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyId: number | null) =>
      UsersService.setActiveCompany(companyId),
    onSuccess: async (data) => {
      // La variable de módulo se actualiza antes de invalidar: así las
      // consultas que se vuelven a pedir ya llevan el encabezado nuevo.
      if (userId) setActiveCompanyId(userId, data.activeCompanyId);
      queryClient.setQueryData(MY_COMPANIES_KEY, data);
      await invalidateAllExceptMyCompanies(queryClient);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo cambiar la empresa"
      );
    },
  });
}

/** Empresas habilitadas de un usuario (ADMIN). */
export function useUserCompanies(userId: number) {
  return useQuery({
    queryKey: ["users", "companies", userId],
    queryFn: () => UsersService.getUserCompanies(userId),
    enabled: !!userId,
  });
}

export function useSetUserCompanies(userId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyIds: number[]) =>
      UsersService.setUserCompanies(userId, companyIds),
    onSuccess: (data) => {
      queryClient.setQueryData(["users", "companies", userId], data);
      // Si se editó al propio usuario, cambian sus empresas habilitadas.
      queryClient.invalidateQueries({ queryKey: MY_COMPANIES_KEY });
      toast.success("Empresas habilitadas actualizadas");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudieron guardar las empresas"
      );
    },
  });
}
