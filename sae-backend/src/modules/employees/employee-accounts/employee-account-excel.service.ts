import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";

export interface EmployeeAccountExcelRow {
  date: Date;
  category: string;
  paymentMethod: string | null;
  detail: string | null;
  period: string | null;
  debit: number;
  credit: number;
  balance: number;
  createdBy: string | null;
  status: string | null;
  notes: string | null;
}

export interface EmployeeAccountExcelInput {
  employeeName: string;
  employeeCode: string | null;
  cuil: string | null;
  companyName: string;
  from: Date | null;
  /** Inclusive */
  to: Date | null;
  /** Los totales se calculan con Decimal en el servicio; acá sólo se muestran */
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  generatedBy: string;
  rows: EmployeeAccountExcelRow[];
}

const MONEY = "#,##0.00;[Red]-#,##0.00";
const DATE = "dd/mm/yyyy";
const HEADER_ROW = 9;
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EDF3" },
};

/** Estado de cuenta corriente de un empleado, con saldo corrido. */
@Injectable()
export class EmployeeAccountExcelService {
  async build(input: EmployeeAccountExcelInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Cuentas del personal";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Cuenta corriente", {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    sheet.columns = [
      { key: "date", width: 12 },
      { key: "category", width: 16 },
      { key: "paymentMethod", width: 24 },
      { key: "detail", width: 36 },
      { key: "period", width: 10 },
      { key: "debit", width: 16 },
      { key: "credit", width: 16 },
      { key: "balance", width: 16 },
      { key: "createdBy", width: 16 },
      { key: "status", width: 12 },
      { key: "notes", width: 30 },
    ];

    sheet.mergeCells("A1:E1");
    const title = sheet.getCell("A1");
    title.value = `Cuenta corriente · ${input.employeeName}`;
    title.font = { bold: true, size: 14 };
    sheet.getCell("A2").value = [
      input.companyName,
      input.employeeCode ? `Legajo ${input.employeeCode}` : null,
      input.cuil ? `CUIL/DNI ${input.cuil}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    sheet.getCell("A2").font = { color: { argb: "FF6B7280" } };
    sheet.getCell("A3").value = `Período: ${this.period(input.from, input.to)}`;
    sheet.getCell("A4").value =
      `Generado el ${this.formatDate(new Date())} por ${input.generatedBy}`;
    sheet.getCell("A4").font = { color: { argb: "FF6B7280" }, size: 9 };
    sheet.getCell("A6").value =
      "Saldo positivo: la empresa le debe al empleado. Negativo: el empleado le debe a la empresa.";
    sheet.getCell("A6").font = { italic: true, color: { argb: "FF6B7280" }, size: 9 };

    const summary: Array<[string, number]> = [
      ["Saldo inicial", input.openingBalance],
      ["Total debe", input.totalDebit],
      ["Total haber", input.totalCredit],
      ["Saldo final", input.closingBalance],
    ];
    summary.forEach(([label, value], i) => {
      const row = 2 + i;
      const labelCell = sheet.getCell(`F${row}`);
      labelCell.value = label;
      labelCell.font = { bold: i === 3 };
      labelCell.alignment = { horizontal: "right" };
      const valueCell = sheet.getCell(`H${row}`);
      valueCell.value = value;
      valueCell.numFmt = MONEY;
      valueCell.font = { bold: i === 3 };
    });

    const headerRow = sheet.getRow(HEADER_ROW);
    headerRow.values = [
      "Fecha",
      "Categoría",
      "Medio de pago",
      "Detalle",
      "Período",
      "Debe",
      "Haber",
      "Saldo",
      "Registró",
      "Estado",
      "Observaciones",
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle" };
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    const openingRow = sheet.addRow({
      detail: "Saldo al inicio del período",
      balance: input.openingBalance,
    });
    openingRow.font = { italic: true, color: { argb: "FF6B7280" } };

    for (const r of input.rows) {
      sheet.addRow({
        date: r.date,
        category: r.category,
        paymentMethod: r.paymentMethod ?? "",
        detail: r.detail ?? "",
        period: r.period ?? "",
        debit: r.debit > 0 ? r.debit : null,
        credit: r.credit > 0 ? r.credit : null,
        balance: r.balance,
        createdBy: r.createdBy ?? "",
        status: r.status ?? "",
        notes: r.notes ?? "",
      });
    }

    const totalsRow = sheet.addRow({
      detail: "Totales",
      debit: input.totalDebit,
      credit: input.totalCredit,
      balance: input.closingBalance,
    });
    totalsRow.font = { bold: true };
    totalsRow.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    sheet.getColumn("date").numFmt = DATE;
    for (const key of ["debit", "credit", "balance"]) {
      sheet.getColumn(key).numFmt = MONEY;
    }
    for (const key of ["detail", "notes"]) {
      sheet.getColumn(key).alignment = { wrapText: true, vertical: "top" };
    }
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW, column: 11 },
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
