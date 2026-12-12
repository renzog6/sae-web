// filepath: sae-frontend/lib/help/modules.ts

/** Módulos en que se agrupan las guías de ayuda, en el orden del índice */
export const helpModules = [
  { id: "general", title: "Primeros pasos" },
  { id: "personal", title: "Personal" },
  { id: "flota", title: "Equipos" },
  { id: "neumaticos", title: "Neumáticos" },
] as const;

export type HelpModuleId = (typeof helpModules)[number]["id"];

/**
 * Ayuda contextual: qué guía abre el botón «Ayuda» del encabezado según la
 * pantalla. Gana el prefijo más largo; sin coincidencia, abre el índice.
 * Al agregar una guía, sumá acá las rutas de las pantallas que explica.
 */
const contextualHelp: { prefix: string; slug: string }[] = [
  { prefix: "/dashboard", slug: "primeros-pasos" },
  { prefix: "/employees", slug: "alta-de-empleado" },
  { prefix: "/employees/new", slug: "alta-de-empleado" },
  { prefix: "/employees/categories", slug: "alta-de-empleado" },
  { prefix: "/employees/positions", slug: "alta-de-empleado" },
  { prefix: "/employees/vacations", slug: "vacaciones" },
  // La ficha de un empleado (/employees/123/...) se resuelve en helpSlugFor
  { prefix: "/equipments", slug: "alta-de-equipo" },
  { prefix: "/equipments/categories", slug: "catalogo-de-equipos" },
  { prefix: "/equipments/types", slug: "catalogo-de-equipos" },
  { prefix: "/equipments/models", slug: "catalogo-de-equipos" },
  { prefix: "/equipments/axle-templates", slug: "ejes-de-un-equipo" },
  { prefix: "/equipments/transactions", slug: "compra-y-venta-de-equipos" },
  { prefix: "/tires", slug: "alta-de-neumaticos" },
  { prefix: "/tires/sizes", slug: "alta-de-neumaticos" },
  { prefix: "/tires/models", slug: "alta-de-neumaticos" },
  { prefix: "/tires/assignments", slug: "montaje-de-neumaticos" },
  { prefix: "/tires/rotations", slug: "montaje-de-neumaticos" },
];

/** Guía de la ficha según la pestaña: /employees/12/vacations → vacaciones */
const detailTabs: { base: string; tab: string; slug: string }[] = [
  { base: "employees", tab: "", slug: "ficha-del-empleado" },
  { base: "employees", tab: "vacations", slug: "vacaciones" },
  { base: "employees", tab: "edit", slug: "alta-de-empleado" },
  { base: "equipments", tab: "", slug: "alta-de-equipo" },
  { base: "equipments", tab: "axle-configurator", slug: "ejes-de-un-equipo" },
  { base: "equipments", tab: "tires", slug: "montaje-de-neumaticos" },
];

/** Slug de la guía para la ruta actual, o `null` para ir al índice */
export function helpSlugFor(pathname: string): string | null {
  const detail = /^\/(employees|equipments)\/\d+(?:\/([^/]+))?/.exec(pathname);
  if (detail) {
    const [, base, tab = ""] = detail;
    const hit =
      detailTabs.find((d) => d.base === base && d.tab === tab) ??
      detailTabs.find((d) => d.base === base && d.tab === "");
    return hit?.slug ?? null;
  }

  let best: { prefix: string; slug: string } | undefined;
  for (const entry of contextualHelp) {
    const matches = pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`);
    if (matches && (!best || entry.prefix.length > best.prefix.length)) best = entry;
  }
  return best?.slug ?? null;
}
