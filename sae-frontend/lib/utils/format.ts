// filepath: sae-frontend/lib/utils/format.ts
// Formateadores compartidos para tablas y vistas (es-AR).

export { formatDate } from "./date";

const EMPTY = "—";

/**
 * Convierte a número un valor de la API: number, string o un Decimal de Prisma
 * serializado con su forma interna de decimal.js (`{ s, e, d }`), que es como
 * llegan hoy los campos Decimal (p. ej. `rimDiameter`).
 */
export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "object") {
    const { s, e, d } = value as { s?: number; e?: number; d?: number[] };
    if (!Array.isArray(d) || d.length === 0 || typeof e !== "number") {
      return null;
    }
    // decimal.js guarda los dígitos en bloques de 7 (base 1e7); `e` es el
    // exponente en base 10 del primer dígito.
    const digits =
      String(d[0]) + d.slice(1).map((limb) => String(limb).padStart(7, "0")).join("");
    const n = Number(`${digits[0]}.${digits.slice(1) || "0"}e${e}`) * (s === -1 ? -1 : 1);
    return Number.isFinite(n) ? n : null;
  }
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Número con separadores de es-AR. `decimals` fija la cantidad de decimales. */
export function formatNumber(
  value: unknown,
  options: { decimals?: number; suffix?: string } = {},
): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  const { decimals, suffix } = options;
  const text = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 2,
  }).format(n);
  return suffix ? `${text} ${suffix}` : text;
}

/** Importe en pesos con dos decimales: "$ 1.234,50". */
export function formatMoney(value: unknown): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  return (
    "$ " +
    new Intl.NumberFormat("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n)
  );
}

/** Kilómetros enteros: "12.500 km". */
export function formatKm(value: unknown): string {
  return formatNumber(value, { decimals: 0, suffix: "km" });
}

/** Texto o guion largo si está vacío. */
export function formatText(value: unknown): string {
  if (value === null || value === undefined) return EMPTY;
  const text = String(value).trim();
  return text === "" ? EMPTY : text;
}
