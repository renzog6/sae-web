"use client";

import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";

/** Id del empleado de la ruta `/employees/[id]`; 0 si no es un número válido. */
export function useEmployeeId(): number {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

/** Rol del usuario actual. `isLoading` es true mientras se resuelve la sesión. */
export function useIsAdmin() {
  const { data: session, status } = useSession();
  return {
    isAdmin: session?.user?.role === "ADMIN",
    isLoading: status === "loading",
  };
}
