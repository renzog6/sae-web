import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";

export interface EmployeeBalancesExcelRow {
  employeeCode: string | null;
  name: string;
  cuil: string | null;
  status: string;
  lastEntryDate: Date | null;
  balance: number;
}

export interface EmployeeBalancesExcelInput {
  companyName: string;
  date: Date;
  generatedBy: string;
  /** Los totales se calculan con Decimal en el servicio; acá sólo se muestran */
  totalInFavorOfEmployees: number;
  totalInFavorOfCompany: number;
  netBalance: number;
  rows: EmployeeBalancesExcelRow[];
}

const MONEY = "#,##0.00;[Red]-#,##0.00";
const DATE = "dd/mm/yyyy";
const HEADER_ROW = 8;
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EDF3" },
};

/** Saldos de las cuentas corrientes de todos los empleados de una empresa. */
@Injectable()
export class EmployeeBalancesExcelService {
  async build(input: EmployeeBalancesExcelInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Cuentas del personal";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Saldos", {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    sheet.columns = [
      { key: "employeeCode", width: 10 },
      { key: "name", width: 34 },
      { key: "cuil", width: 16 },
      { key: "status", width: 10 },
      { key: "lastEntryDate", width: 14 },
      { key: "balance", width: 18 },
    ];

    sheet.mergeCells("A1:F1");
    const title = sheet.getCell("A1");
    title.value = `Saldos de cuentas corrientes al ${this.formatDate(input.date)}`;
    title.font = { bold: true, size: 14 };
    sheet.getCell("A2").value = input.companyName;
    sheet.getCell("A2").font = { color: { argb: "FF6B7280" } };
    sheet.getCell("A3").value =
      `Generado el ${this.formatDate(new Date())} por ${input.generatedBy}`;
    sheet.getCell("A3").font = { color: { argb: "FF6B7280" }, size: 9 };
    sheet.getCell("A6").value =
      "Saldo positivo: la empresa le debe al empleado. Negativo: el empleado le debe a la empresa.";
    sheet.getCell("A6").font = { italic: true, color: { argb: "FF6B7280" }, size: 9 };

    const summary: Array<[string, number]> = [
      ["A favor de los empleados", input.totalInFavorOfEmployees],
      ["A favor de la empresa", input.totalInFavorOfCompany],
      ["Saldo neto", input.netBalance],
    ];
    summary.forEach(([label, value], i) => {
      const row = 2 + i;
      const labelCell = sheet.getCell(`D${row}`);
      labelCell.value = label;
      labelCell.alignment = { horizontal: "right" };
      labelCell.font = { bold: i === 2 };
      const valueCell = sheet.getCell(`F${row}`);
      valueCell.value = value;
      valueCell.numFmt = MONEY;
      valueCell.font = { bold: i === 2 };
    });

    const headerRow = sheet.getRow(HEADER_ROW);
    headerRow.values = ["Legajo", "Apellido y nombre", "CUIL", "Estado", "Último mov.", "Saldo"];
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    for (const r of input.rows) {
      sheet.addRow({
        employeeCode: r.employeeCode ?? "",
        name: r.name,
        cuil: r.cuil ?? "",
        status: r.status,
        lastEntryDate: r.lastEntryDate,
        balance: r.balance,
      });
    }

    const totalsRow = sheet.addRow({
      name: `Total (${input.rows.length} empleados)`,
      balance: input.netBalance,
    });
    totalsRow.font = { bold: true };
    totalsRow.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    sheet.getColumn("lastEntryDate").numFmt = DATE;
    sheet.getColumn("balance").numFmt = MONEY;
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW, column: 6 },
    };

    return Buffer.from(await workbook.xlsx.writeBuffer());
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
