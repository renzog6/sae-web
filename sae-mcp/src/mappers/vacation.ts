import { arrayOf, compact, type Raw } from "./raw.js";

export interface VacationSummaryRow {
  anio: number;
  asignados: number;
  tomados: number;
  saldo: number;
}

/**
 * Períodos de vacaciones y resumen por año. ASSIGNED = días acreditados,
 * TAKEN = días tomados; saldo = asignados − tomados.
 */
export function mapVacations(vacations: Raw, anio?: number) {
  const all = arrayOf(vacations);
  const rows = all.filter((v: Raw) => anio === undefined || v.year === anio);
  rows.sort((a: Raw, b: Raw) => b.year - a.year || String(b.startDate).localeCompare(String(a.startDate)) || b.id - a.id);

  const periodos = rows.map((v: Raw) =>
    compact({
      id: v.id,
      tipo: v.type === "ASSIGNED" ? "acreditado" : "tomado",
      anio: v.year,
      dias: v.days,
      desde: v.startDate,
      hasta: v.endDate,
      detalle: v.detail,
    }),
  );

  const sum = (list: Raw[]) => {
    const t = { asignados: 0, tomados: 0, saldo: 0 };
    for (const v of list) {
      const days = Number(v.days) || 0;
      if (v.type === "ASSIGNED") t.asignados += days;
      else t.tomados += days;
    }
    t.saldo = t.asignados - t.tomados;
    return t;
  };

  const years = [...new Set<number>(rows.map((v: Raw) => v.year))].sort((a, b) => b - a);
  const resumenPorAnio: VacationSummaryRow[] = years.map((y) => ({ anio: y, ...sum(rows.filter((v: Raw) => v.year === y)) }));

  return {
    ...(anio !== undefined ? { anioFiltrado: anio, totalDelAnio: sum(rows) } : {}),
    totalGeneral: { descripcion: "todos los años", ...sum(all) },
    resumenPorAnio,
    periodos,
  };
}
