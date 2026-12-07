import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import PDFDocument = require("pdfkit");

export interface DepositsReportRow {
  employeeCode: string | null;
  employeeName: string;
  cuil: string | null;
  bankName: string | null;
  bankCbu: string | null;
  bankAlias: string | null;
  netDeposit: number;
  judicialDeposit: number;
}

export interface DepositsReportInput {
  companyName: string;
  companyCuit: string;
  /** MM/YYYY */
  period: string;
  depositsDate: Date | null;
  status: string;
  generatedBy: string;
  rows: DepositsReportRow[];
  totalNet: number;
  totalJudicial: number;
}

export interface AlimonyReportInput {
  companyName: string;
  companyCuit: string;
  /** MM/YYYY */
  period: string;
  depositsDate: Date | null;
  generatedBy: string;
  rows: Array<{
    employeeCode: string | null;
    employeeName: string;
    cuil: string | null;
    reference: string | null;
    amount: number;
  }>;
  total: number;
}

const MONEY = "#,##0.00;[Red]-#,##0.00";
const HEADER_ROW = 6;
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EDF3" },
};

const moneyText = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Reporte de depósitos de una liquidación, para cargar las transferencias en el banco. */
@Injectable()
export class PayrollReportService {
  async depositsExcel(input: DepositsReportInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Sueldos";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Depósitos", {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.columns = [
      { key: "employeeCode", width: 9 },
      { key: "employeeName", width: 32 },
      { key: "cuil", width: 16 },
      { key: "bankName", width: 20 },
      { key: "bankCbu", width: 25 },
      { key: "bankAlias", width: 22 },
      { key: "netDeposit", width: 18 },
      { key: "judicialDeposit", width: 18 },
      { key: "total", width: 18 },
    ];

    sheet.mergeCells("A1:F1");
    sheet.getCell("A1").value = `Depósitos de sueldos · ${input.period}`;
    sheet.getCell("A1").font = { bold: true, size: 14 };
    sheet.getCell("A2").value = `${input.companyName} · CUIT ${input.companyCuit}`;
    sheet.getCell("A3").value = this.subtitle(input);
    sheet.getCell("A3").font = { color: { argb: "FF6B7280" }, size: 9 };

    const header = sheet.getRow(HEADER_ROW);
    header.values = [
      "Legajo",
      "Empleado",
      "CUIL",
      "Banco",
      "CBU",
      "Alias",
      "Caja de ahorro",
      "Cuenta judicial",
      "Total",
    ];
    header.font = { bold: true };
    header.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    for (const r of input.rows) {
      const row = sheet.addRow({
        ...r,
        // El CBU como texto, para que Excel no lo redondee
        bankCbu: r.bankCbu ?? "",
        total: r.netDeposit + r.judicialDeposit,
      });
      for (const key of ["netDeposit", "judicialDeposit", "total"]) {
        row.getCell(key).numFmt = MONEY;
      }
      if (!r.bankCbu && !r.bankAlias && r.netDeposit > 0) {
        row.getCell("bankCbu").value = "Sin cuenta cargada";
        row.getCell("bankCbu").font = { color: { argb: "FFB91C1C" }, italic: true };
      }
    }

    const totals = sheet.addRow({
      employeeName: `Total (${input.rows.length} empleados)`,
      netDeposit: input.totalNet,
      judicialDeposit: input.totalJudicial,
      total: input.totalNet + input.totalJudicial,
    });
    totals.font = { bold: true };
    for (const key of ["netDeposit", "judicialDeposit", "total"]) {
      totals.getCell(key).numFmt = MONEY;
    }
    totals.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW + input.rows.length, column: 9 },
    };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async alimonyExcel(input: AlimonyReportInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Sueldos";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Retenciones", {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.columns = [
      { key: "employeeCode", width: 9 },
      { key: "employeeName", width: 32 },
      { key: "cuil", width: 16 },
      { key: "reference", width: 40 },
      { key: "period", width: 10 },
      { key: "amount", width: 18 },
    ];
    sheet.mergeCells("A1:E1");
    sheet.getCell("A1").value = `Retenciones alimentarias · ${input.period}`;
    sheet.getCell("A1").font = { bold: true, size: 14 };
    sheet.getCell("A2").value = `${input.companyName} · CUIT ${input.companyCuit}`;
    sheet.getCell("A3").value = this.subtitle({ ...input, status: "", rows: [], totalNet: 0, totalJudicial: 0 });
    sheet.getCell("A3").font = { color: { argb: "FF6B7280" }, size: 9 };

    const header = sheet.getRow(HEADER_ROW);
    header.values = ["Legajo", "Empleado", "CUIL", "Expediente / cuenta judicial", "Período", "Importe"];
    header.font = { bold: true };
    header.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });
    for (const r of input.rows) {
      const row = sheet.addRow({ ...r, reference: r.reference ?? "", period: input.period });
      row.getCell("amount").numFmt = MONEY;
      if (!(r.amount > 0)) {
        row.getCell("amount").value = "Sin importe cargado";
        row.getCell("amount").font = { color: { argb: "FFB91C1C" }, italic: true };
      }
    }
    const totals = sheet.addRow({
      employeeName: `Total (${input.rows.length} empleados)`,
      amount: input.total,
    });
    totals.font = { bold: true };
    totals.getCell("amount").numFmt = MONEY;
    totals.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async depositsPdf(input: DepositsReportInput): Promise<Buffer> {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const bottom = doc.page.height - doc.page.margins.bottom;
    // [título, ancho, alineación]
    const columns: Array<[string, number, "left" | "right"]> = [
      ["Legajo", 40, "left"],
      ["Empleado", 140, "left"],
      ["CUIL", 74, "left"],
      ["Banco", 74, "left"],
      ["CBU", 128, "left"],
      ["Alias", 86, "left"],
      ["Caja de ahorro", 78, "right"],
      ["C. judicial", 72, "right"],
      ["Total", 78, "right"],
    ];
    const rowHeight = 16;

    doc.font("Helvetica-Bold").fontSize(15).text(`Depósitos de sueldos · ${input.period}`, left, 36);
    doc.font("Helvetica").fontSize(10).text(`${input.companyName} · CUIT ${input.companyCuit}`);
    doc.fillColor("#6B7280").fontSize(8).text(this.subtitle(input)).fillColor("black");

    let y = doc.y + 10;
    const drawHeader = () => {
      doc.rect(left, y - 3, right - left, rowHeight).fill("#E8EDF3").fillColor("black");
      this.drawRow(doc, columns, y, columns.map(([title]) => title), "Helvetica-Bold");
      y += rowHeight;
    };
    drawHeader();

    for (const r of input.rows) {
      if (y + rowHeight > bottom - 20) {
        doc.addPage();
        y = doc.page.margins.top;
        drawHeader();
      }
      const missing = !r.bankCbu && !r.bankAlias && r.netDeposit > 0;
      this.drawRow(doc, columns, y, [
        r.employeeCode ?? "",
        r.employeeName,
        r.cuil ?? "",
        r.bankName ?? "",
        missing ? "Sin cuenta cargada" : (r.bankCbu ?? ""),
        r.bankAlias ?? "",
        r.netDeposit ? moneyText.format(r.netDeposit) : "",
        r.judicialDeposit ? moneyText.format(r.judicialDeposit) : "",
        moneyText.format(r.netDeposit + r.judicialDeposit),
      ]);
      doc
        .moveTo(left, y + rowHeight - 4)
        .lineTo(right, y + rowHeight - 4)
        .lineWidth(0.3)
        .strokeColor("#D1D5DB")
        .stroke();
      y += rowHeight;
    }

    if (y + rowHeight > bottom) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    this.drawRow(
      doc,
      columns,
      y + 2,
      [
        "",
        `Total (${input.rows.length} empleados)`,
        "",
        "",
        "",
        "",
        moneyText.format(input.totalNet),
        moneyText.format(input.totalJudicial),
        moneyText.format(input.totalNet + input.totalJudicial),
      ],
      "Helvetica-Bold",
    );

    doc.end();
    return done;
  }

  private drawRow(
    doc: InstanceType<typeof PDFDocument>,
    columns: Array<[string, number, "left" | "right"]>,
    y: number,
    values: string[],
    font = "Helvetica",
  ) {
    let x = doc.page.margins.left;
    doc.font(font).fontSize(8);
    columns.forEach(([, width, align], i) => {
      doc.text(values[i] ?? "", x + 2, y, {
        width: width - 4,
        height: 10,
        align,
        lineBreak: false,
        ellipsis: true,
      });
      x += width;
    });
  }

  private subtitle(input: DepositsReportInput) {
    const when = input.depositsDate
      ? `Depositado el ${this.formatDate(input.depositsDate)}`
      : "Depósitos todavía no registrados";
    return `${when} · Generado el ${this.formatDate(new Date(), false)} por ${input.generatedBy}`;
  }

  private formatDate(value: Date, utc = true) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: utc ? "UTC" : "America/Argentina/Buenos_Aires",
    }).format(value);
  }
}
