import { STOCK_COVERAGE_LABEL, TIRE_STATUS, labelOf, show } from "./enums.js";
import { compact, type Raw } from "./raw.js";

export function mapTire(raw: Raw) {
  const open = (raw.assignments ?? []).find((a: Raw) => !a.endDate);
  const eq = open?.positionConfig?.axle?.equipment;
  return compact({
    id: raw.id,
    serie: raw.serialNumber,
    estado: labelOf(TIRE_STATUS, raw.status),
    marca: raw.model?.brand?.name,
    modelo: raw.model?.name,
    medida: raw.model?.size?.mainCode,
    kmTotales: raw.totalKm,
    recapados: raw.recapCount,
    ultimoRecapado: raw.lastRecapAt,
    montadoEn: open
      ? compact({
          equipoId: eq?.id,
          equipo: eq?.name ?? eq?.internalCode,
          patente: eq?.licensePlate,
          eje: open.positionConfig?.axle?.order,
          posicion: open.positionConfig?.positionKey,
          desde: open.startDate,
        })
      : undefined,
  });
}

/** Resumen de stock por medida (compacto). */
export function mapStockRow(r: Raw) {
  return compact({
    medida: r.mainCode,
    alias: r.aliases?.length ? r.aliases : undefined,
    stock: { total: r.stock?.total, nuevos: r.stock?.new, recapados: r.stock?.recapped },
    enReparacion: r.underRepair,
    enRecapado: r.inRecap,
    montados: r.mounted,
    flota: {
      posiciones: r.fleet?.positions,
      montadas: r.fleet?.mounted,
      libres: r.fleet?.free,
      auxiliosLibres: r.fleet?.spareFree,
    },
    cobertura: show(STOCK_COVERAGE_LABEL, r.coverage),
    faltante: r.shortage,
    modelosEnStock: (r.models ?? []).slice(0, 5).map((m: Raw) => ({ marca: m.brand, modelo: m.name, enStock: m.inStock })),
    equiposQueNecesitan: (r.equipmentNeeding ?? []).slice(0, 5).map((e: Raw) =>
      compact({ id: e.id, nombre: e.name, patente: e.licensePlate, libres: e.free }),
    ),
  });
}

export function normalizeSize(value: string): string {
  return value.toLowerCase().replace(/[\s/\-.,]/g, "");
}

/** Códigos de una medida: mainCode y alias (strings en el resumen de stock, { aliasCode } en /tires/sizes). */
function codesOf(row: Raw): string[] {
  const aliases = (row.aliases ?? []).map((a: Raw) => (typeof a === "string" ? a : a?.aliasCode));
  return [row.mainCode, ...aliases].filter((c): c is string => typeof c === "string" && c.length > 0);
}

/**
 * Medidas que coinciden con el texto, ignorando espacios, "/", "-" y "." ("295 80R22.5" = "295/80R22.5").
 * Si alguna coincide exactamente, devuelve sólo esas; si no, las que lo contienen.
 */
export function filterSizes<T extends Raw>(rows: T[], medida: string): T[] {
  const n = normalizeSize(medida);
  if (!n) return rows;
  const exact = rows.filter((r) => codesOf(r).some((c) => normalizeSize(c) === n));
  if (exact.length > 0) return exact;
  return rows.filter((r) => codesOf(r).some((c) => normalizeSize(c).includes(n)));
}

export function matchesSize(row: Raw, medida: string): boolean {
  return filterSizes([row], medida).length === 1;
}

/** Resuelve una medida escrita a mano contra el catálogo completo de medidas. */
export function pickSize(medida: string, sizes: Raw[]): { kind: "none" } | { kind: "one"; id: number } | { kind: "many"; candidates: string[] } {
  const found = filterSizes(sizes, medida);
  if (found.length === 0) return { kind: "none" };
  if (found.length === 1) return { kind: "one", id: found[0].id };
  return { kind: "many", candidates: found.map((s) => s.mainCode) };
}
