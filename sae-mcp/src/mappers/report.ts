import type { Raw } from "./raw.js";

/** costo-km llega por neumático: se agrupa por marca (si no, serían miles de filas). */
export function aggregateCostPerKm(rows: Raw[]) {
  const byBrand = new Map<string, { neumaticos: number; costoRecapados: number; km: number }>();
  for (const r of rows) {
    const brand = r.brand ?? "Sin marca";
    const acc = byBrand.get(brand) ?? { neumaticos: 0, costoRecapados: 0, km: 0 };
    acc.neumaticos += 1;
    acc.costoRecapados += Number(r.totalCost) || 0;
    acc.km += Number(r.km) || 0;
    byBrand.set(brand, acc);
  }
  return [...byBrand.entries()]
    .map(([marca, a]) => ({
      marca,
      neumaticos: a.neumaticos,
      costoRecapados: Math.round(a.costoRecapados * 100) / 100,
      km: a.km,
      costoPorKm: a.km > 0 ? Math.round((a.costoRecapados / a.km) * 10000) / 10000 : null,
    }))
    .sort((a, b) => b.neumaticos - a.neumaticos);
}
