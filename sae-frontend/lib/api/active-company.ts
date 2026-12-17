// filepath: sae-frontend/lib/api/active-company.ts
//
// Empresa activa del usuario para el encabezado `X-Company-Id`.
//
// Es una variable de módulo (no estado de React) para que `ApiClient` la lea en
// cada pedido sin depender de un proveedor. Arranca desde localStorage (caché
// inmediata, así las primeras consultas ya salen con el encabezado correcto) y
// el selector de la barra superior la reconcilia con `GET /users/me/companies`.
// Se guarda junto con el id de usuario para no usar la elección de otra sesión.

const STORAGE_KEY = "sae.activeCompany";

interface Stored {
  userId: number;
  companyId: number | null;
}

let current: { userId: number; companyId: number | null } | null = null;

function readStored(): Stored | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    if (typeof parsed?.userId !== "number") return null;
    return {
      userId: parsed.userId,
      companyId: typeof parsed.companyId === "number" ? parsed.companyId : null,
    };
  } catch {
    return null;
  }
}

/** Empresa activa del usuario (`null` = "Todas": no se envía el encabezado). */
export function getActiveCompanyId(userId?: number | null): number | null {
  if (!userId) return null;
  if (!current) current = readStored();
  return current && current.userId === userId ? current.companyId : null;
}

/** Fija la empresa activa y la guarda como caché local. */
export function setActiveCompanyId(
  userId: number,
  companyId: number | null
): void {
  current = { userId, companyId };
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ userId, companyId } satisfies Stored)
    );
  } catch {
    // localStorage no disponible: se sigue sólo en memoria.
  }
}

type ResetListener = () => void;
let resetListener: ResetListener | null = null;

/**
 * Registra qué hacer cuando la API rechaza la empresa activa (403 "No tenés
 * acceso a esa empresa"): el selector actualiza sus datos y refresca las
 * consultas. Es un callback para que `ApiClient` no dependa del queryClient.
 */
export function onActiveCompanyReset(listener: ResetListener | null): void {
  resetListener = listener;
}

/** Vuelve a "Todas" tras un rechazo de la API y avisa al selector. */
export function resetActiveCompany(userId: number): void {
  setActiveCompanyId(userId, null);
  resetListener?.();
}

/** Mensaje con el que el backend rechaza una empresa no habilitada. */
export const COMPANY_FORBIDDEN_MESSAGE = "No tenés acceso a esa empresa";
