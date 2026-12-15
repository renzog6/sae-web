import { EQUIPMENT_STATUS, labelOf } from "./enums.js";
import { arrayOf, compact, type Raw } from "./raw.js";

export function mapEquipmentSummary(raw: Raw) {
  return compact({
    id: raw.id,
    codigoInterno: raw.internalCode,
    nombre: raw.name,
    patente: raw.licensePlate,
    chasis: raw.chassis,
    anio: raw.year,
    estado: labelOf(EQUIPMENT_STATUS, raw.status),
    categoria: raw.category?.name,
    tipo: raw.type?.name,
    marca: raw.model?.brand?.name,
    modelo: raw.model?.name,
    version: raw.version?.name,
    empresa: raw.company ? { id: raw.company.id, nombre: raw.company.name } : undefined,
  });
}

export function equipmentCandidate(raw: Raw): { id: number; label: string } {
  const parts = [raw.internalCode, raw.name, raw.licensePlate ? `patente ${raw.licensePlate}` : undefined].filter(Boolean);
  return { id: raw.id, label: parts.join(" · ") || `equipo ${raw.id}` };
}

/** Neumáticos montados por posición: configuración de posiciones + asignaciones abiertas. */
export function mapEquipmentTires(positions: Raw, openAssignments: Raw) {
  const byPosition = new Map<number, Raw>();
  for (const a of arrayOf(openAssignments)) byPosition.set(a.positionConfigId, a);

  return arrayOf(positions).map((p: Raw) => {
    const a = byPosition.get(p.id);
    const tire = a?.tire;
    const position = compact({
      eje: p.axle?.order,
      tipoEje: p.axle?.axleType,
      posicion: p.positionKey,
      numero: p.positionNumber,
      medidaEje: p.axle?.tireSize?.mainCode,
    });
    return {
      ...position,
      neumatico: tire
        ? compact({
            id: tire.id,
            serie: tire.serialNumber,
            marca: tire.model?.brand?.name,
            modelo: tire.model?.name,
            medida: tire.model?.size?.mainCode,
            montadoDesde: a.startDate,
          })
        : null,
    };
  });
}
