import { INCIDENT_TYPE, labelOf } from "./enums.js";
import { compact, type Raw } from "./raw.js";

export function mapIncident(raw: Raw) {
  return compact({
    id: raw.id,
    tipo: labelOf(INCIDENT_TYPE, raw.type),
    descripcion: raw.description,
    desde: raw.startDate,
    hasta: raw.endDate,
    certificadoMedico: raw.doctorNote,
    licenciaPaga: raw.paidLeave,
  });
}

/**
 * Filtra por superposición con [desde, hasta] (YYYY-MM-DD). startDate/endDate son DateTime, pero la web
 * los guarda como medianoche UTC de una fecha de calendario: por eso se compara el día UTC (sin pasar a UTC-3).
 * El backend no filtra por fecha.
 */
export function filterIncidentsByDate(items: Raw[], desde?: string, hasta?: string): Raw[] {
  if (!desde && !hasta) return items;
  return items.filter((i) => {
    const start = String(i.startDate ?? i.createdAt ?? "").slice(0, 10);
    const end = String(i.endDate ?? i.startDate ?? i.createdAt ?? "").slice(0, 10);
    if (!start) return false;
    if (desde && end < desde) return false;
    if (hasta && start > hasta) return false;
    return true;
  });
}
