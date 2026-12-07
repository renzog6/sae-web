import type * as ExcelJS from "exceljs";
import { Prisma } from "../../../../generated/prisma/client";

/**
 * Lectura de la planilla histórica «Detalle de Haberes» (una hoja por empleado,
 * PLAN-NOMINA-CUENTAS-CORRIENTES.md §2.1) para tomar el saldo inicial de cada
 * uno a una fecha de corte.
 *
 * - Título en las primeras filas: «Apellido Nombre - Alta: dd/mm/aaaa».
 * - Encabezado con Fecha, Debe y Haber (y opcionalmente Saldo).
 * - Saldo = Σ(haber − debe) de las filas con fecha hasta el corte, redondeando
 *   cada importe a centavos (la planilla tiene importes con 3 o 4 decimales).
 * - Las filas sin fecha (precargadas a futuro) y las posteriores al corte no
 *   se suman; se informan.
 */

export interface SpreadsheetSheetBalance {
  sheetName: string;
  /** Nombre tomado del título de la hoja, o el nombre de la hoja */
  title: string;
  /** YYYY-MM-DD, si el título trae «Alta: dd/mm/aaaa» */
  hireDate: string | null;
  balance: Prisma.Decimal;
  /** Saldo que muestra la planilla en la última fila sumada, para comparar */
  sheetBalance: Prisma.Decimal | null;
  rowsCounted: number;
  rowsWithoutDate: number;
  rowsAfterCutoff: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface SpreadsheetSkippedSheet {
  sheetName: string;
  reason: string;
}

type HeaderColumns = {
  row: number;
  date: number;
  debit: number;
  credit: number;
  balance: number | null;
};

const MAX_HEADER_ROW = 10;

export function readOpeningBalances(
  workbook: ExcelJS.Workbook,
  cutoff: Date,
): { sheets: SpreadsheetSheetBalance[]; skipped: SpreadsheetSkippedSheet[] } {
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  const sheets: SpreadsheetSheetBalance[] = [];
  const skipped: SpreadsheetSkippedSheet[] = [];

  for (const ws of workbook.worksheets) {
    const header = findHeader(ws);
    if (!header) {
      skipped.push({
        sheetName: ws.name,
        reason: "No tiene las columnas Fecha, Debe y Haber",
      });
      continue;
    }
    const { title, hireDate } = readTitle(ws, header.row, ws.name);

    let balance = new Prisma.Decimal(0);
    let sheetBalance: Prisma.Decimal | null = null;
    let rowsCounted = 0;
    let rowsWithoutDate = 0;
    let rowsAfterCutoff = 0;
    let firstDate: string | null = null;
    let lastDate: string | null = null;

    for (let r = header.row + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const debit = cellMoney(row.getCell(header.debit).value);
      const credit = cellMoney(row.getCell(header.credit).value);
      if (debit.isZero() && credit.isZero()) continue;

      const date = cellDate(row.getCell(header.date).value);
      if (!date) {
        rowsWithoutDate++;
        continue;
      }
      if (date > cutoffKey) {
        rowsAfterCutoff++;
        continue;
      }
      balance = balance.plus(credit).minus(debit);
      rowsCounted++;
      if (!firstDate || date < firstDate) firstDate = date;
      if (!lastDate || date > lastDate) lastDate = date;
      if (header.balance != null) {
        const shown = cellNumber(row.getCell(header.balance).value);
        sheetBalance =
          shown == null ? null : new Prisma.Decimal(shown).toDecimalPlaces(2);
      }
    }

    if (rowsCounted === 0 && rowsWithoutDate === 0 && rowsAfterCutoff === 0) {
      skipped.push({ sheetName: ws.name, reason: "No tiene movimientos" });
      continue;
    }
    sheets.push({
      sheetName: ws.name,
      title,
      hireDate,
      balance,
      sheetBalance,
      rowsCounted,
      rowsWithoutDate,
      rowsAfterCutoff,
      firstDate,
      lastDate,
    });
  }
  return { sheets, skipped };
}

// ── Coincidencia de hojas con empleados ─────────────────────────────────

export interface MatchCandidate {
  id: number;
  firstName: string;
  lastName: string;
  status: string;
}

export type SheetMatch =
  | { employeeId: number; by: "TITLE" | "SHEET_NAME" }
  | { employeeId: null; candidates: number[] };

/**
 * Busca el empleado de una hoja por nombre: el apellido completo tiene que
 * estar en el título y además al menos un nombre (o su inicial, en el nombre
 * de la hoja, por ejemplo «Curbeti J.»). Si quedan varios, se prefieren los
 * activos y los de más nombres coincidentes; si sigue el empate, no se elige.
 */
export function matchSheetToEmployee(
  sheet: { title: string; sheetName: string },
  employees: MatchCandidate[],
): SheetMatch {
  const byTitle = rank(tokens(sheet.title), employees, false);
  if (byTitle.employeeId != null) return { employeeId: byTitle.employeeId, by: "TITLE" };
  if (byTitle.candidates.length > 1) return { employeeId: null, candidates: byTitle.candidates };

  const bySheet = rank(tokens(sheet.sheetName), employees, true);
  if (bySheet.employeeId != null) {
    return { employeeId: bySheet.employeeId, by: "SHEET_NAME" };
  }
  return { employeeId: null, candidates: bySheet.candidates };
}

function rank(
  words: string[],
  employees: MatchCandidate[],
  allowInitials: boolean,
): { employeeId: number | null; candidates: number[] } {
  const scored: Array<{ e: MatchCandidate; score: number }> = [];
  for (const e of employees) {
    const last = tokens(e.lastName);
    if (!last.length || !last.every((t) => words.includes(t))) continue;
    const rest = words.filter((w) => !last.includes(w));
    const first = tokens(e.firstName);
    const hits = first.filter(
      (t) =>
        rest.includes(t) ||
        (allowInitials && rest.some((w) => w.length === 1 && t.startsWith(w))),
    ).length;
    if (hits === 0) continue;
    scored.push({ e, score: hits * 2 + (e.status === "ACTIVE" ? 1 : 0) });
  }
  if (!scored.length) return { employeeId: null, candidates: [] };
  scored.sort((a, b) => b.score - a.score);
  const best = scored.filter((s) => s.score === scored[0].score);
  return best.length === 1
    ? { employeeId: best[0].e.id, candidates: [best[0].e.id] }
    : { employeeId: null, candidates: best.map((s) => s.e.id) };
}

export function tokens(value: string): string[] {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

// ── Celdas ──────────────────────────────────────────────────────────────

function findHeader(ws: ExcelJS.Worksheet): HeaderColumns | null {
  for (let r = 1; r <= Math.min(MAX_HEADER_ROW, ws.rowCount); r++) {
    const columns = new Map<string, number>();
    ws.getRow(r).eachCell((cell, col) => {
      const text = typeof cell.value === "string" ? tokens(cell.value).join("") : "";
      if (text && !columns.has(text)) columns.set(text, col);
    });
    const date = columns.get("fecha");
    const debit = columns.get("debe");
    const credit = columns.get("haber");
    if (date && debit && credit) {
      return { row: r, date, debit, credit, balance: columns.get("saldo") ?? null };
    }
  }
  return null;
}

function readTitle(ws: ExcelJS.Worksheet, headerRow: number, fallback: string) {
  for (let r = 1; r < headerRow; r++) {
    let text: string | null = null;
    ws.getRow(r).eachCell((cell) => {
      if (!text && typeof cell.value === "string" && cell.value.trim()) {
        text = cell.value.trim();
      }
    });
    if (!text) continue;
    const match = /^(.*?)\s*-\s*Alta:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(text);
    if (match) {
      const [, name, d, m, y] = match;
      return {
        title: name.trim() || fallback,
        hireDate: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`,
      };
    }
    return { title: text, hireDate: null };
  }
  return { title: fallback, hireDate: null };
}

/** Valor numérico de una celda (número, fórmula con resultado o texto numérico) */
function cellNumber(value: ExcelJS.CellValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const n = Number(value.replace(",", "."));
    return value.trim() && Number.isFinite(n) ? n : null;
  }
  if (value && typeof value === "object" && "result" in value) {
    const result = (value as { result?: unknown }).result;
    return typeof result === "number" && Number.isFinite(result) ? result : null;
  }
  return null;
}

/** Importe de una celda, redondeado a centavos */
function cellMoney(value: ExcelJS.CellValue): Prisma.Decimal {
  const n = cellNumber(value);
  return new Prisma.Decimal(n ?? 0).toDecimalPlaces(2);
}

/** Fecha de una celda como YYYY-MM-DD (las fechas de Excel llegan en UTC) */
function cellDate(value: ExcelJS.CellValue): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (value && typeof value === "object" && "result" in value) {
    const result = (value as { result?: unknown }).result;
    if (result instanceof Date) return result.toISOString().slice(0, 10);
  }
  return null;
}
