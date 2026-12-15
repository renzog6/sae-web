/** Valores en español que aceptan las herramientas, y su enum del backend. */
export const EQUIPMENT_STATUS = {
  activo: "ACTIVE",
  inactivo: "INACTIVE",
  mantenimiento: "MAINTENANCE",
  retirado: "RETIRED",
  vendido: "SOLD",
} as const;

export const TIRE_STATUS = {
  stock: "IN_STOCK",
  montado: "IN_USE",
  reparacion: "UNDER_REPAIR",
  recapado: "RECAP",
  baja: "DISCARDED",
} as const;

export const EMPLOYEE_STATUS = {
  activo: "ACTIVE",
  suspendido: "SUSPENDED",
  baja: "TERMINATED",
} as const;

export const INCIDENT_TYPE = {
  enfermedad: "SICK_LEAVE",
  disciplinaria: "DISCIPLINARY",
  apercibimiento: "WARNING",
  accidente: "ACCIDENT",
  emergencia_familiar: "FAMILY_EMERGENCY",
  ausencia_injustificada: "UNJUSTIFIED_ABSENCE",
  vacaciones: "VACATION_LEAVE",
} as const;

export const DOCUMENT_CATEGORY = {
  titulo: "TITLE",
  factura_compra: "PURCHASE_INVOICE",
  factura_venta: "SALE_INVOICE",
  foto: "PHOTO",
  seguro: "INSURANCE",
  vtv: "TECHNICAL_INSPECTION",
  manual: "MANUAL",
  contrato: "CONTRACT",
  otro: "OTHER",
} as const;

export type EnumMap = Readonly<Record<string, string>>;

/** Claves en español, tipadas como tupla para z.enum. */
export function esKeys<const M extends EnumMap>(map: M): [keyof M & string, ...(keyof M & string)[]] {
  return Object.keys(map) as [keyof M & string, ...(keyof M & string)[]];
}

/** Valor en español → enum del backend. */
export function toBackend(map: EnumMap, es: string | undefined): string | undefined {
  if (es === undefined) return undefined;
  const value = map[es];
  if (!value) throw new Error(`Valor no válido: ${es}`);
  return value;
}

/** Enum del backend → valor en español (si no lo conoce, devuelve el original). */
export function labelOf(map: EnumMap, backend: string | null | undefined): string | undefined {
  if (!backend) return undefined;
  return Object.entries(map).find(([, v]) => v === backend)?.[0] ?? backend;
}

/** Enums que sólo se muestran (no se piden): se traducen al español para el agente. */
export const CASH_BOX_TYPE_LABEL: EnumMap = { MAIN: "principal", SECONDARY: "secundaria" };

export const CASH_MOVEMENT_TYPE_LABEL: EnumMap = {
  INCOME: "ingreso",
  EXPENSE: "egreso",
  TRANSFER_IN: "transferencia_entrada",
  TRANSFER_OUT: "transferencia_salida",
  OPENING_BALANCE: "saldo_inicial",
  ADJUSTMENT: "ajuste",
};

export const CONTACT_TYPE_LABEL: EnumMap = {
  EMAIL: "email",
  PHONE: "teléfono",
  WHATSAPP: "whatsapp",
  TELEGRAM: "telegram",
  INSTAGRAM: "instagram",
  LINKEDIN: "linkedin",
  OTHER: "otro",
};

export const STOCK_COVERAGE_LABEL: EnumMap = {
  SHORTAGE: "faltante",
  EXACT: "justo",
  COVERED: "cubierto",
  NO_DEMAND: "sin_demanda",
};

/** Traduce un valor mostrado; si no lo conoce, lo deja como vino. */
export function show(map: EnumMap, backend: string | null | undefined): string | undefined {
  if (!backend) return undefined;
  return map[backend] ?? backend;
}
