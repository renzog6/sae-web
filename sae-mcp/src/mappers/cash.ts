import { CASH_BOX_TYPE_LABEL, CASH_MOVEMENT_TYPE_LABEL, show } from "./enums.js";
import { compact, type Raw } from "./raw.js";

/** Montos: se devuelven como los manda el backend (texto decimal). */
export function mapCashBox(raw: Raw) {
  const custodian = raw.custodianEmployee?.person;
  return compact({
    id: raw.id,
    nombre: raw.name,
    descripcion: raw.description,
    tipo: show(CASH_BOX_TYPE_LABEL, raw.type),
    estado: raw.status === "OPEN" ? "abierta" : raw.status === "CLOSED" ? "cerrada" : "desconocido",
    empresa: raw.company ? { id: raw.company.id, nombre: raw.company.name } : undefined,
    saldoInicial: raw.initialBalance,
    saldoActual: raw.currentBalance,
    responsable: raw.responsibleName ?? raw.responsibleUser?.name,
    custodio: custodian ? `${custodian.lastName}, ${custodian.firstName}` : undefined,
    abiertaEl: raw.openedAt,
    cerradaEl: raw.closedAt,
  });
}

export function mapCashMovement(raw: Raw) {
  return compact({
    id: raw.id,
    fecha: movementDateOut(raw.movementDate),
    tipo: show(CASH_MOVEMENT_TYPE_LABEL, raw.type),
    monto: raw.amount,
    descripcion: raw.description,
    contraparte: raw.counterpartyName,
    categoria: raw.expenseCategory?.name ?? raw.category,
    comprobante: raw.receiptNumber,
    ordenPago: raw.paymentOrder
      ? compact({ id: raw.paymentOrder.id, numero: raw.paymentOrder.number, beneficiario: raw.paymentOrder.payeeName, motivo: raw.paymentOrder.purpose })
      : undefined,
    transferencia: raw.cashTransfer?.number,
    anulado: (raw.reversals?.length ?? 0) > 0 ? true : undefined,
    anulaAlMovimiento: raw.reversalOfId,
    creadoPor: raw.createdBy?.username,
  });
}

const MIDNIGHT_UTC = /^\d{4}-\d{2}-\d{2}T00:00:00(\.0+)?Z$/;

/**
 * Día de un movimiento: el día UTC del instante, igual que la web, el PDF del
 * comprobante y el Excel de la caja. Las fechas cargadas a mano se guardan a
 * medianoche UTC y quedan en su día; un instante generado por el sistema entre
 * las 21:00 y las 24:00 de Argentina cae en el día UTC siguiente, como en la web.
 */
export function movementDay(iso: unknown): string {
  const t = Date.parse(String(iso ?? ""));
  if (Number.isNaN(t)) return "";
  return new Date(t).toISOString().slice(0, 10);
}

/** `fecha` de salida: YYYY-MM-DD si es fecha de calendario; si no, el instante ISO. */
export function movementDateOut(iso: unknown): string | undefined {
  const s = String(iso ?? "");
  if (!s) return undefined;
  return MIDNIGHT_UTC.test(s) ? s.slice(0, 10) : s;
}

/** Filtra por día (YYYY-MM-DD, ver movementDay). El backend sólo pagina; no filtra por fecha. */
export function filterMovementsByDate(items: Raw[], desde?: string, hasta?: string): Raw[] {
  if (!desde && !hasta) return items;
  return items.filter((m) => {
    const d = movementDay(m.movementDate);
    return d !== "" && !(desde && d < desde) && !(hasta && d > hasta);
  });
}
