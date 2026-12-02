import { promises as fs } from "fs";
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
      cashBoxName: "Caja principal",
      companyName: "RCM SA",
      companyDocument: "30-12345678-9",
      counterpartyName: "Proveedor de prueba",
      counterpartyDocument: "20-12345678-1",
      counterpartyAddress: "Villa Minetti, Santa Fe",
      description: "Pago de insumos",
      createdByName: "Usuario operador",
      approvedByName: "Usuario administrador",
    });

    const document = await PDFDocument.load(pdf);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(document.getPageCount()).toBe(1);
    expect(document.getTitle()).toBe("RECIBO DE EGRESO REC-2026-00000123");
    expect(document.getAuthor()).toBe("RCM SA");
  });

  it("labels cash received as an income receipt", async () => {
    const pdf = await service.generate({
      receiptNumber: "REC-2026-00000124",
      movementDate: new Date("2026-12-02T12:00:00.000Z"),
      movementType: "INCOME",
      amount: "20.00",
      cashBoxName: "Caja secundaria",
      companyName: "RCM SA",
      companyDocument: "30-12345678-9",
      counterpartyName: "Cliente de prueba",
      description: "Devolución recibida",
      createdByName: "Usuario operador",
      approvedByName: "Usuario administrador",
    });

    const document = await PDFDocument.load(pdf);
    expect(document.getTitle()).toBe("RECIBO DE INGRESO REC-2026-00000124");
  });

  it("reports an unavailable template instead of returning a fake receipt", async () => {
    const readFile = jest
      .spyOn(fs, "readFile")
      .mockRejectedValueOnce(new Error("template missing"));

    await expect(
      service.generate({
        receiptNumber: "REC-2026-00000125",
        movementDate: new Date("2026-12-02T12:00:00.000Z"),
        movementType: "INCOME",
        amount: "20.00",
        cashBoxName: "Caja principal",
        companyName: "RCM SA",
        companyDocument: "30-12345678-9",
        counterpartyName: "Cliente",
        description: "Ingreso",
        createdByName: "Operador",
        approvedByName: "Administrador",
      }),
    ).rejects.toThrow("No se pudo leer la plantilla de recibo de caja");

    readFile.mockRestore();
  });
});
