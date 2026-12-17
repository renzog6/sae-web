import { CONTACT_TYPE_LABEL, show } from "./enums.js";
import { compact, type Raw } from "./raw.js";

/** Nombres de los rubros de la empresa (lista aplanada `[{ id, name }]`). */
function rubrosOf(raw: Raw): string[] | undefined {
  const names = (raw.businessCategories ?? []).map((c: Raw) => c.name).filter(Boolean);
  return names.length ? names : undefined;
}

export function mapCompany(raw: Raw, contacts?: Raw[]) {
  const direcciones = (raw.addresses ?? []).map((a: Raw) =>
    [[a.street, a.number].filter(Boolean).join(" "), a.floor ? `piso ${a.floor}` : "", a.apartment ? `dpto ${a.apartment}` : "", a.neighborhood]
      .filter(Boolean)
      .join(", "),
  );
  return compact({
    id: raw.id,
    cuit: raw.cuit,
    nombre: raw.name,
    razonSocial: raw.businessName,
    rubros: rubrosOf(raw),
    propia: raw.isOwn,
    informacion: raw.information,
    direcciones: direcciones.filter(Boolean).length ? direcciones.filter(Boolean) : undefined,
    contactos: contacts?.map((c) => compact({ tipo: show(CONTACT_TYPE_LABEL, c.type), valor: c.value, etiqueta: c.label })),
  });
}

export function mapCompanySummary(raw: Raw) {
  return compact({ id: raw.id, cuit: raw.cuit, nombre: raw.name, razonSocial: raw.businessName, rubros: rubrosOf(raw), propia: raw.isOwn });
}
