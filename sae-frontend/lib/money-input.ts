// filepath: sae-frontend/lib/money-input.ts
// Importes escritos a mano en formato argentino (punto de miles, coma decimal).

/**
 * Acepta "1594149.48", "1.594.149,48", "1594149,48" o "2.600.000" y devuelve
 * "1594149.48". Sin coma, los puntos seguidos de tres dígitos son de miles.
 */
export function normalizeMoney(value: string): string {
  const trimmed = value.replace(/\s|\$/g, "");
  if (trimmed.includes(",")) return trimmed.replace(/\./g, "").replace(",", ".");
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) return trimmed.replace(/\./g, "");
  return trimmed;
}

const MONEY = /^\d{1,13}(?:\.\d{1,2})?$/;

export function isValidMoney(value: string) {
  return MONEY.test(normalizeMoney(value));
}

/**
 * Muestra un importe con punto de miles y coma decimal: "2600000" → "2.600.000,00".
 * Si el texto no es un importe válido lo devuelve como está.
 */
export function formatMoneyInput(value: string): string {
  const normalized = normalizeMoney(value);
  if (!MONEY.test(normalized)) return value;
  const [int, dec = ""] = normalized.split(".");
  const grouped = int.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${grouped},${dec.padEnd(2, "0")}`;
}

/** Como `normalizeMoney`, pero admite un signo menos adelante: "-1.234,50" → "-1234.50" */
export function normalizeSignedMoney(value: string): string {
  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const body = normalizeMoney(negative ? trimmed.slice(1) : trimmed);
  return negative ? `-${body}` : body;
}

export function isValidSignedMoney(value: string) {
  return /^-?\d{1,13}(?:\.\d{1,2})?$/.test(normalizeSignedMoney(value));
}

/** Como `formatMoneyInput`, conservando el signo menos */
export function formatSignedMoneyInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.startsWith("-")) return formatMoneyInput(trimmed);
  const body = trimmed.slice(1);
  return isValidMoney(body) ? `-${formatMoneyInput(body)}` : value;
}
