import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";

export interface CashMovementsExcelRow {
  date: Date;
  type: string;
  number: string | null;
  counterparty: string | null;
  counterpartyDocument: string | null;
  description: string | null;
  category: string | null;
  createdBy: string | null;
  /** Importe con signo: positivo entra, negativo sale */
  amount: number;
  balance: number;
  status: string | null;
}

export interface CashMovementsExcelInput {
  cashBoxName: string;
  companyName: string;
  from: Date | null;
  /** Inclusive */
  to: Date | null;
  openingBalance: number;
  rows: CashMovementsExcelRow[];
  generatedBy: string;
}

const MONEY = '#,##0.00;[Red]-#,##0.00';
const DATE = "dd/mm/yyyy";
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EDF3" },
};

/** Planilla de movimientos de una caja, con saldo corrido. */
@Injectable()
export class CashMovementsExcelService {
  async build(input: CashMovementsExcelInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Tesorería";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Movimientos", {
      views: [{ state: "frozen", ySplit: 9 }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    sheet.columns = [
      { key: "date", width: 12 },
      { key: "type", width: 22 },
      { key: "number", width: 20 },
      { key: "counterparty", width: 30 },
      { key: "counterpartyDocument", width: 16 },
      { key: "description", width: 40 },
      { key: "category", width: 18 },
      { key: "incoming", width: 15 },
      { key: "outgoing", width: 15 },
      { key: "balance", width: 16 },
      { key: "createdBy", width: 16 },
      { key: "status", width: 14 },
    ];

    const incoming = input.rows.reduce((sum, r) => sum + Math.max(r.amount, 0), 0);
    const outgoing = input.rows.reduce((sum, r) => sum + Math.max(-r.amount, 0), 0);
    const closing = input.openingBalance + incoming - outgoing;

    // Encabezado del reporte
    sheet.mergeCells("A1:F1");
    const title = sheet.getCell("A1");
    title.value = `Movimientos de caja · ${input.cashBoxName}`;
    title.font = { bold: true, size: 14 };
    sheet.getCell("A2").value = input.companyName;
    sheet.getCell("A2").font = { color: { argb: "FF6B7280" } };
    sheet.getCell("A3").value = `Período: ${this.period(input.from, input.to)}`;
    sheet.getCell("A4").value =
      `Generado el ${this.formatDate(new Date())} por ${input.generatedBy}`;
    sheet.getCell("A4").font = { color: { argb: "FF6B7280" }, size: 9 };

    const summary: Array<[string, number]> = [
      ["Saldo inicial", input.openingBalance],
      ["Entradas", incoming],
      ["Salidas", outgoing],
      ["Saldo final", closing],
    ];
    summary.forEach(([label, value], i) => {
      const row = 2 + i;
      const labelCell = sheet.getCell(`H${row}`);
      labelCell.value = label;
      labelCell.font = { bold: i === 3 };
      labelCell.alignment = { horizontal: "right" };
      const valueCell = sheet.getCell(`J${row}`);
      valueCell.value = value;
      valueCell.numFmt = MONEY;
      valueCell.font = { bold: i === 3 };
    });

    // Tabla
    const headerRow = sheet.getRow(9);
    headerRow.values = [
      "Fecha",
      "Movimiento",
      "Recibo / N.º",
      "Contraparte",
      "CUIT / DNI",
      "Concepto",
      "Categoría",
      "Entrada",
      "Salida",
      "Saldo",
      "Registró",
      "Estado",
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle" };
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    const openingRow = sheet.addRow({
      description: "Saldo al inicio del período",
      balance: input.openingBalance,
    });
    openingRow.font = { italic: true, color: { argb: "FF6B7280" } };

    for (const r of input.rows) {
      sheet.addRow({
        date: r.date,
        type: r.type,
        number: r.number ?? "",
        counterparty: r.counterparty ?? "",
        counterpartyDocument: r.counterpartyDocument ?? "",
        description: r.description ?? "",
        category: r.category ?? "",
        incoming: r.amount > 0 ? r.amount : null,
        outgoing: r.amount < 0 ? -r.amount : null,
        balance: r.balance,
        createdBy: r.createdBy ?? "",
        status: r.status ?? "",
      });
    }

    const totalsRow = sheet.addRow({
      description: "Totales",
      incoming,
      outgoing,
      balance: closing,
    });
    totalsRow.font = { bold: true };
    totalsRow.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    sheet.getColumn("date").numFmt = DATE;
    for (const key of ["incoming", "outgoing", "balance"]) {
      sheet.getColumn(key).numFmt = MONEY;
    }
    sheet.getColumn("description").alignment = { wrapText: true, vertical: "top" };
    sheet.autoFilter = {
      from: { row: 9, column: 1 },
      to: { row: 9, column: 12 },
    };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private period(from: Date | null, to: Date | null) {
    if (from && to) return `${this.formatDate(from)} al ${this.formatDate(to)}`;
    if (from) return `desde el ${this.formatDate(from)}`;
    if (to) return `hasta el ${this.formatDate(to)}`;
    return "todos los movimientos";
  }

  private formatDate(value: Date) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(value);
  }
}
