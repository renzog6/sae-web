import { PDFDocument } from "pdf-lib";
import { CashReceiptPdfService } from "./cash-receipt-pdf.service";

describe("CashReceiptPdfService", () => {
  const service = new CashReceiptPdfService();

  it("generates a valid one-page receipt PDF with its identifying metadata", async () => {
    const pdf = await service.generate({
      receiptNumber: "REC-2026-00000123",
      movementDate: new Date("2026-12-02T12:00:00.000Z"),
      movementType: "EXPENSE",
      amount: "1234.56",
      companyName: "RCM SA",
      counterpartyName: "Proveedor de prueba",
      counterpartyDocument: "20-12345678-1",
      counterpartyAddress: "Villa Minetti, Santa Fe",
      description: "Pago de insumos",
    });

    const document = await PDFDocument.load(pdf);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(document.getPageCount()).toBe(1);
    expect(document.getTitle()).toBe("ORDEN DE PAGO / RECIBO REC-2026-00000123");
    // Hoja A4 de la plantilla, con el formulario ya aplanado
    const { width, height } = document.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
    expect(document.getForm().getFields()).toHaveLength(0);
    expect(document.getAuthor()).toBe("RCM SA");
  });

  it("labels cash received as an income receipt", async () => {
    const pdf = await service.generate({
      receiptNumber: "REC-2026-00000124",
      movementDate: new Date("2026-12-02T12:00:00.000Z"),
      movementType: "INCOME",
      amount: "20.00",
      companyName: "RCM SA",
      counterpartyName: "Cliente de prueba",
      description: "Devolución recibida",
    });

    const document = await PDFDocument.load(pdf);
    expect(document.getTitle()).toBe("RECIBO REC-2026-00000124");
  });

  it("fills the template and tolerates characters the font cannot encode", async () => {
    const pdf = await service.generate({
      receiptNumber: "REC-2026-00000125",
      movementDate: new Date("2026-12-02T12:00:00.000Z"),
      movementType: "ADJUSTMENT",
      amount: "-21000.00",
      companyName: "RCM SA",
      counterpartyName: "Arqueo → diferencia ✔",
      description: "Ajuste por arqueo 🧾 ".repeat(20),
      categoryName: "Otros",
    });

    const document = await PDFDocument.load(pdf, { throwOnInvalidObject: true });
    expect(document.getPageCount()).toBe(1);
    expect(document.getTitle()).toBe("COMPROBANTE DE AJUSTE REC-2026-00000125");
  });

  it("writes amounts in Spanish words", () => {
    const words = (value: string) =>
      (service as unknown as { amountInWords(v: string): string }).amountInWords(value);
    expect(words("21000.00")).toBe("veintiún mil pesos con 00/100");
    expect(words("1.50")).toBe("un peso con 50/100");
    expect(words("31000000.10")).toBe("treinta y un millones de pesos con 10/100");
    expect(words("-100.00")).toBe("menos cien pesos con 00/100");
  });
});
