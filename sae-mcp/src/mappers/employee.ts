import { CONTACT_TYPE_LABEL, EMPLOYEE_STATUS, labelOf, show } from "./enums.js";
import { compact, type Raw } from "./raw.js";

/**
 * Campos que NUNCA salen de las herramientas: cuenta bancaria y retención
 * alimentaria. El mapper arma la salida campo por campo (lista blanca), así
 * que un campo nuevo del backend no se filtra solo.
 */
export function mapEmployee(raw: Raw, opts: { datosPersonales?: boolean } = {}): Record<string, unknown> {
  const person = raw.person ?? {};
  const base = compact({
    id: raw.id,
    legajo: raw.employeeCode,
    nombre: [person.lastName, person.firstName].filter(Boolean).join(", "),
    estado: labelOf(EMPLOYEE_STATUS, raw.status),
    empresa: raw.company ? { id: raw.company.id, nombre: raw.company.name } : undefined,
    categoria: raw.category?.name,
    puesto: raw.position?.name,
    fechaIngreso: raw.hireDate,
    fechaEgreso: raw.endDate,
  });
  if (!opts.datosPersonales) return base;

  const a = person.address;
  const domicilio = a
    ? [
        [a.street, a.number].filter(Boolean).join(" "),
        a.floor ? `piso ${a.floor}` : "",
        a.apartment ? `dpto ${a.apartment}` : "",
        a.neighborhood,
        a.city?.name,
        a.city?.province?.name,
      ]
        .filter(Boolean)
        .join(", ")
    : undefined;
  const contactos = (person.contacts ?? [])
    .map((l: Raw) => l.contact)
    .filter(Boolean)
    .map((c: Raw) => compact({ tipo: show(CONTACT_TYPE_LABEL, c.type), valor: c.value, etiqueta: c.label }));

  return {
    ...base,
    ...compact({
      dni: person.dni,
      cuil: person.cuil,
      fechaNacimiento: person.birthDate,
      domicilio: domicilio || undefined,
    }),
    contactos,
  };
}

/** Candidato para elegir entre varias coincidencias. */
export function employeeCandidate(raw: Raw): { id: number; label: string } {
  const person = raw.person ?? {};
  const name = [person.lastName, person.firstName].filter(Boolean).join(", ");
  return { id: raw.id, label: `${name}${raw.employeeCode ? ` (legajo ${raw.employeeCode})` : ""}` };
}
