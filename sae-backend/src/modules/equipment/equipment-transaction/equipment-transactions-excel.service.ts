import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";

export interface EquipmentTransactionsExcelRow {
  date: Date;
  /** PURCHASE | SALE */
  type: string;
  equipmentType: string | null;
  brand: string | null;
  model: string | null;
  year: number | null;
  licensePlate: string | null;
  internalCode: string | null;
  company: string | null;
  companyCuit: string | null;
  currency: string;
  amount: number;
  exchangeRate: number | null;
  amountARS: number | null;
  observation: string | null;
}

export interface EquipmentTransactionsExcelInput {
  rows: EquipmentTransactionsExcelRow[];
  /** Filtros aplicados, en texto (ej. «Operación: Compra»). */
  filters: string[];
}

const MONEY = "#,##0.00";
const RATE = "#,##0.00####";
const DATE = "dd/mm/yyyy";
const HEADER_ROW = 8;
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EDF3" },
};
const TYPE_LABEL: Record<string, string> = { PURCHASE: "Compra", SALE: "Venta" };

/** Planilla del listado de compras y ventas de equipos. */
@Injectable()
export class EquipmentTransactionsExcelService {
  async build(input: EquipmentTransactionsExcelInput): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SAE - Equipos";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Transacciones", {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    sheet.columns = [
      { key: "date", width: 12 },
      { key: "type", width: 10 },
      { key: "equipmentType", width: 20 },
      { key: "brand", width: 16 },
      { key: "model", width: 22 },
      { key: "year", width: 8 },
      { key: "licensePlate", width: 12 },
      { key: "internalCode", width: 12 },
      { key: "company", width: 34 },
      { key: "companyCuit", width: 15 },
      { key: "currency", width: 8 },
      { key: "amount", width: 16 },
      { key: "exchangeRate", width: 12 },
      { key: "amountARS", width: 18 },
      { key: "observation", width: 40 },
    ];

    const purchases = input.rows.filter((r) => r.type === "PURCHASE");
    const sales = input.rows.filter((r) => r.type === "SALE");
    const sumARS = (rows: EquipmentTransactionsExcelRow[]) =>
      rows.reduce((sum, r) => sum + (r.amountARS ?? 0), 0);

    // Encabezado
    sheet.mergeCells("A1:H1");
    const title = sheet.getCell("A1");
    title.value = "Transacciones de equipos";
    title.font = { bold: true, size: 14 };
    sheet.getCell("A2").value = input.filters.length
      ? `Filtros: ${input.filters.join(" · ")}`
      : "Todas las compras y ventas";
    sheet.getCell("A2").font = { color: { argb: "FF6B7280" } };
    sheet.getCell("A3").value = `Generado el ${this.formatDate(new Date())}`;
    sheet.getCell("A3").font = { color: { argb: "FF6B7280" }, size: 9 };

    const summary: Array<[string, number, number]> = [
      ["Compras", purchases.length, sumARS(purchases)],
      ["Ventas", sales.length, sumARS(sales)],
    ];
    sheet.getCell("L2").value = "Cantidad";
    sheet.getCell("N2").value = "Total en pesos";
    for (const cell of [sheet.getCell("L2"), sheet.getCell("N2")]) {
      cell.font = { bold: true };
      cell.alignment = { horizontal: "right" };
    }
    summary.forEach(([label, count, total], i) => {
      const row = 3 + i;
      const labelCell = sheet.getCell(`K${row}`);
      labelCell.value = label;
      labelCell.alignment = { horizontal: "right" };
      sheet.getCell(`L${row}`).value = count;
      const totalCell = sheet.getCell(`N${row}`);
      totalCell.value = total;
      totalCell.numFmt = MONEY;
    });

    // Tabla
    const headerRow = sheet.getRow(HEADER_ROW);
    headerRow.values = [
      "Fecha",
      "Operación",
      "Tipo de equipo",
      "Marca",
      "Modelo",
      "Año",
      "Patente",
      "Código",
      "Proveedor / Cliente",
      "CUIT",
      "Moneda",
      "Importe",
      "Tipo de cambio",
      "Importe en pesos",
      "Observación",
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle" };
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.border = { bottom: { style: "thin", color: { argb: "FF9CA3AF" } } };
    });

    for (const r of input.rows) {
      sheet.addRow({
        date: r.date,
        type: TYPE_LABEL[r.type] ?? r.type,
        equipmentType: r.equipmentType ?? "",
        brand: r.brand ?? "",
        model: r.model ?? "",
        year: r.year,
        licensePlate: r.licensePlate ?? "",
        internalCode: r.internalCode ?? "",
        company: r.company ?? "",
        companyCuit: r.companyCuit ?? "",
        currency: r.currency,
        amount: r.amount,
        exchangeRate: r.currency === "ARS" ? null : r.exchangeRate,
        amountARS: r.amountARS,
        observation: r.observation ?? "",
      });
    }

    const lastRow = HEADER_ROW + input.rows.length;
    sheet.getColumn("date").numFmt = DATE;
    sheet.getColumn("amount").numFmt = MONEY;
    sheet.getColumn("exchangeRate").numFmt = RATE;
    sheet.getColumn("amountARS").numFmt = MONEY;
    sheet.getColumn("observation").alignment = { wrapText: true, vertical: "top" };
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: Math.max(lastRow, HEADER_ROW), column: 15 },
    };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private formatDate(value: Date) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(value);
  }
}
