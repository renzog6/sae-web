/**
 * Rutas GET que puede consultar `sae_get`. Lista curada a mano a partir de
 * ../sae-backend/openapi.json (un test verifica que cada plantilla exista).
 *
 * Quedan afuera a propósito:
 *  - todo GET con @Roles(Role.ADMIN) (usuarios, liquidaciones, sueldos, cuentas
 *    corrientes y saldos de empleados, órdenes de pago, transferencias,
 *    custodios, auditoría de archivos);
 *  - binarios y exportaciones (PDF, Excel, descargas): llegan en la fase 3;
 *  - /api/auth/*;
 *  - endpoints que devuelven la ficha completa del empleado o la persona
 *    (cuenta bancaria, alimentos, DNI/CUIL): empleados, personas, contactos,
 *    domicilios, vacaciones, novedades, inspecciones, historial; para eso
 *    están las herramientas dedicadas, que usan mappers.
 *  - transacciones de equipos (precios de compra y venta);
 *  - movimientos de caja (contraparte, documentos): sólo por sae_movimientos_caja,
 *    que usa su propio mapper.
 *
 * Si cambian los @Roles de algún GET, revisar esta lista (ver PLAN-MCP-SAE.md §8).
 */
export const ALLOWED_TEMPLATES: readonly string[] = [
  "/api/dashboard/summary",

  // Equipos y catálogo
  "/api/equipments",
  "/api/equipments/{id}",
  "/api/equipment-categories",
  "/api/equipment-categories/{id}",
  "/api/equipment-types",
  "/api/equipment-types/{id}",
  "/api/equipment-types/by-category/{categoryId}",
  "/api/equipment-models",
  "/api/equipment-models/{id}",
  "/api/equipment-models/by-type/{typeId}",
  "/api/equipment-versions",
  "/api/equipment-versions/{id}",
  "/api/equipment-versions/by-model/{modelId}",
  "/api/axle-templates",
  "/api/axle-templates/{id}",
  "/api/equipment-axles",
  "/api/equipment-axles/{id}",
  "/api/equipment-axles/summary/equipment",
  "/api/equipment-axles/positions/equipment/{equipmentId}",
  "/api/equipment-maintenance",
  "/api/equipment-maintenance/{id}",

  // Neumáticos
  "/api/tires",
  "/api/tires/{id}",
  "/api/tires/stock/summary",
  "/api/tires/sizes",
  "/api/tires/sizes/{id}",
  "/api/tires/sizes/{sizeId}/aliases",
  "/api/tires/models",
  "/api/tires/models/{id}",
  "/api/tires/positions",
  "/api/tires/positions/{id}",
  "/api/tires/assignments/open",
  "/api/tires/assignments/tire/{tireId}",
  "/api/tires/assignments/equipment/{equipmentId}",
  "/api/tires/rotations",
  "/api/tires/rotations/{id}",
  "/api/tires/recaps",
  "/api/tires/recaps/tire/{tireId}",
  "/api/tires/inspections",
  "/api/tires/inspections/{id}",
  "/api/tires/events",
  "/api/tires/events/{id}",
  "/api/tires/reports/average-life",
  "/api/tires/reports/cost-per-km",
  "/api/tires/reports/over-recap",
  "/api/tires/reports/brand-ranking",
  "/api/tires/reports/yearly-recaps",

  // Empresas y catálogos generales
  "/api/companies",
  "/api/companies/{id}",
  "/api/business-categories",
  "/api/business-categories/{id}",
  "/api/business-subcategories",
  "/api/business-subcategories/{id}",
  "/api/brands",
  "/api/brands/{id}",
  "/api/units",
  "/api/units/{id}",
  "/api/employee-categories",
  "/api/employee-categories/{id}",
  "/api/employee-positions",
  "/api/employee-positions/{id}",

  // Tesorería (sólo lo que el rol USER puede ver; los movimientos van por sae_movimientos_caja)
  "/api/treasury/categories",
  "/api/treasury/cash-boxes",

  // Archivos (listado; la descarga llega en la fase 3)
  "/api/server-files",
];

export const EXAMPLES = ["/api/equipments", "/api/tires/sizes", "/api/companies/{id}", "/api/tires/reports/brand-ranking"];

const compiled = ALLOWED_TEMPLATES.map((template) => ({
  template,
  regex: new RegExp("^" + template.replace(/\{[^}]+\}/g, "[0-9]+").replace(/\//g, "\\/") + "$"),
}));

export type AllowedPath = { ok: true; path: string; template: string } | { ok: false; error: string };

/** Valida `ruta` (con o sin /api) contra la lista. Devuelve la ruta canónica con /api. */
export function resolveAllowedPath(ruta: string): AllowedPath {
  const raw = ruta; // sin trim: espacios y saltos de línea se rechazan, no se "arreglan"
  const deny = (why: string): AllowedPath => ({
    ok: false,
    error: `${why} Rutas permitidas, por ejemplo: ${EXAMPLES.join(", ")}.`,
  });
  if (!raw) return deny("Falta la ruta.");
  if (/[?#\\%\s]/.test(raw) || [...raw].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f)) return deny("La ruta no puede tener query string, espacios ni caracteres especiales (usá \"filtros\" para los parámetros).");
  if (raw.includes("..") || raw.includes("//")) return deny("La ruta no es válida.");
  let path = raw.startsWith("/") ? raw : `/${raw}`;
  if (!path.startsWith("/api/") && path !== "/api") path = `/api${path}`;
  if (path.length > 1) path = path.replace(/\/+$/, "");
  const hit = compiled.find((c) => c.regex.test(path));
  if (!hit) return deny(`La ruta "${raw}" no está permitida en sae_get.`);
  return { ok: true, path, template: hit.template };
}
