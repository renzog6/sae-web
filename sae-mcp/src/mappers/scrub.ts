import type { Raw } from "./raw.js";

/**
 * Claves que no salen en ninguna respuesta de sae_get, sin distinguir mayúsculas
 * y en cualquier nivel: banco/CBU, alimentos, DNI/CUIL/nacimiento, credenciales,
 * hashes y datos internos de almacenamiento (storageKey, sha256), datos de contraparte y de contacto (domicilio, teléfono, email) y textos
 * libres (information, observations, notes), que pueden traer domicilios o notas personales.
 *
 * `alias` suelto NO está en la lista a propósito: rompería los alias de medidas
 * de neumáticos (aliasCode). El alias bancario ya cae por "bank" (bankAlias).
 */
export const SENSITIVE_KEY = /bank|cbu|alimony|dni|cuil|birth|password|hash|token|secret|storagekey|sha256|counterparty(document|address)|address|phone|email|^(information|observations?|notes?)$/i;

function fullName(o: Raw): string | undefined {
  const name = [o?.lastName, o?.firstName].filter(Boolean).join(", ");
  return name || undefined;
}

/** ¿Parece un empleado (ficha completa o con su persona)? */
function isEmployeeLike(o: Raw): boolean {
  if ("employeeCode" in o) return true;
  const p = o.person;
  return !!p && typeof p === "object" && ("firstName" in p || "lastName" in p);
}

/** ¿Parece una persona? */
function isPersonLike(o: Raw): boolean {
  return "firstName" in o && "lastName" in o;
}

/** Empleados y personas incrustados se reducen a { id, nombre }. */
function reduceIdentity(o: Raw): Raw | undefined {
  if (isEmployeeLike(o)) {
    const nombre = fullName(o.person ?? {});
    return nombre ? { id: o.id, nombre } : { id: o.id };
  }
  if (isPersonLike(o)) {
    const nombre = fullName(o);
    return nombre ? { id: o.id, nombre } : { id: o.id };
  }
  return undefined;
}

export function scrubSensitive(value: Raw): Raw {
  if (Array.isArray(value)) return value.map(scrubSensitive);
  if (value && typeof value === "object") {
    const reduced = reduceIdentity(value);
    if (reduced) return reduced;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!SENSITIVE_KEY.test(k)) out[k] = scrubSensitive(v);
    }
    return out;
  }
  return value;
}
