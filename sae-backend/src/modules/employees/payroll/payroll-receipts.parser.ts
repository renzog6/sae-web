import { Prisma } from "../../../../generated/prisma/client";

/**
 * Lectura del «Resumen de Sueldos» que envía el estudio contable (PDF con una
 * fila por empleado: legajo, apellido y nombre, CUIL, ocho columnas de importes
 * y el neto al final). Trabaja sobre el texto ya extraído del PDF.
 *
 * Los importes vienen en formato inglés: "1,415,341.68".
 */

export interface ReceiptRow {
  /** Legajo del estudio contable (no coincide con el del sistema) */
  fileNumber: string;
  name: string;
  /** CUIL tal como figura, 20-12345678-9 */
  cuil: string;
  grossWithDeductions: Prisma.Decimal;
  grossWithoutDeductions: Prisma.Decimal;
  familyAllowance: Prisma.Decimal;
  deductions: Prisma.Decimal;
  net: Prisma.Decimal;
  /** Neto ≠ haberes con desc. + sin desc. + salario familiar − retenciones */
  netMismatch: boolean;
}

export interface ReceiptSummary {
  /** Período del encabezado, si se encontró */
  periodYear: number | null;
  periodMonth: number | null;
  companyCuit: string | null;
  rows: ReceiptRow[];
  /** Totales que declara el PDF, para controlar la lectura */
  declaredCount: number | null;
  declaredNet: Prisma.Decimal | null;
}

const AMOUNT = String.raw`-?\d{1,3}(?:,\d{3})*\.\d{2}`;
const ROW = new RegExp(
  String.raw`^\s*(\d{1,10})\s+(.+?)\s+(\d{2}-?\d{8}-?\d)\s+((?:${AMOUNT}\s+){7}${AMOUNT})\s*$`,
);
const AMOUNTS = new RegExp(AMOUNT, "g");

export function parseReceiptSummary(text: string): ReceiptSummary {
  const lines = text.split(/\r?\n/);
  const rows: ReceiptRow[] = [];
  let declaredCount: number | null = null;
  let declaredNet: Prisma.Decimal | null = null;

  for (const line of lines) {
    const match = ROW.exec(line.replace(/\t/g, " "));
    if (match) {
      const [, fileNumber, name, cuil, amountsText] = match;
      const values = amountsText.match(AMOUNTS)!.map(toDecimal);
      const [withDed, withoutDed, family, deductions] = values;
      const net = values[7];
      rows.push({
        fileNumber,
        name: name.replace(/\s+/g, " ").trim(),
        cuil: formatCuil(cuil),
        grossWithDeductions: withDed,
        grossWithoutDeductions: withoutDed,
        familyAllowance: family,
        deductions,
        net,
        netMismatch: !withDed.plus(withoutDed).plus(family).minus(deductions).equals(net),
      });
      continue;
    }
    if (/Totales:/i.test(line)) {
      const values = line.match(AMOUNTS);
      if (values && values.length >= 8) {
        declaredNet = (declaredNet ?? new Prisma.Decimal(0)).plus(toDecimal(values[7]));
      }
      const count =
        /Pers\.?\s*Afec\.?:?\s*(\d+)/i.exec(line) ?? /Totales:\s*(\d+)\s/i.exec(line);
      if (count) declaredCount = (declaredCount ?? 0) + Number(count[1]);
    }
  }

  const period =
    /Mensual\s+(\d{1,2})\/(\d{4})/i.exec(text) ?? /(\d{1,2})\/(\d{4})\s+Mensual/i.exec(text);
  const cuit =
    /CUIT:\s*(\d{2}-\d{8}-\d)/i.exec(text) ?? /(\d{2}-\d{8}-\d)\s+CUIT:/i.exec(text);
  const month = period ? Number(period[1]) : null;

  return {
    periodYear: period ? Number(period[2]) : null,
    periodMonth: month != null && month >= 1 && month <= 12 ? month : null,
    companyCuit: cuit ? cuit[1] : null,
    rows,
    declaredCount,
    declaredNet,
  };
}

/** Sólo los dígitos de un CUIL o CUIT, para comparar */
export function cuilDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function formatCuil(value: string) {
  const d = cuilDigits(value);
  return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : value;
}

function toDecimal(value: string) {
  return new Prisma.Decimal(value.replace(/,/g, ""));
}
