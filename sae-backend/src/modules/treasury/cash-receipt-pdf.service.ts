import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { promises as fs } from "fs";
import { join } from "path";

export interface CashReceiptPdfInput {
  receiptNumber: string;
  movementDate: Date;
  movementType: "INCOME" | "EXPENSE" | "ADJUSTMENT";
  amount: string;
  cashBoxName: string;
  companyName: string;
  companyDocument: string;
  counterpartyName: string;
  counterpartyDocument?: string | null;
  counterpartyAddress?: string | null;
  description: string;
  createdByName: string;
  approvedByName: string;
}

@Injectable()
export class CashReceiptPdfService {
  async generate(input: CashReceiptPdfInput): Promise<Buffer> {
    let template: Buffer;
    try {
      template = await fs.readFile(
        join(process.cwd(), "assets", "template_recibo_caja.pdf"),
      );
    } catch (error) {
      throw new InternalServerErrorException(
        "No se pudo leer la plantilla de recibo de caja",
        { cause: error },
      );
    }

    let pdf: PDFDocument;
    try {
      pdf = await PDFDocument.load(template);
    } catch (error) {
      throw new InternalServerErrorException(
        "La plantilla de recibo de caja no es un PDF válido",
        { cause: error },
      );
    }

    const page = pdf.getPage(0);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const amount = new Intl.NumberFormat("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(input.amount));
    const source =
      input.movementType === "INCOME"
        ? input.counterpartyName
        : input.companyName;
    const recipient =
      input.movementType === "ADJUSTMENT"
        ? "Responsable de caja"
        : input.counterpartyName;
    const receivedLine =
      input.movementType === "INCOME"
        ? `RECIBIMOS DE: ${input.counterpartyName} · A FAVOR DE: ${input.companyName}`
        : `RECIBÍ DE: ${source}`;
    const title =
      input.movementType === "INCOME"
        ? "RECIBO DE INGRESO"
        : input.movementType === "EXPENSE"
          ? "RECIBO DE EGRESO"
          : "COMPROBANTE DE AJUSTE";
    const color = rgb(0.12, 0.16, 0.22);

    this.cover(page, { x: 45, y: 777, width: 360, height: 20 });
    this.drawFitted(page, title, bold, {
      x: 51,
      y: 784,
      maxWidth: 340,
      size: 12,
      color,
    });

    this.cover(page, { x: 45, y: 757, width: 270, height: 17 });
    page.drawText(`N.º: ${input.receiptNumber}`, {
      x: 51,
      y: 765,
      font: bold,
      size: 9,
      color,
    });
    this.cover(page, { x: 444, y: 757, width: 115, height: 17 });
    page.drawText(this.formatDate(input.movementDate), {
      x: 449,
      y: 765,
      font: regular,
      size: 9,
      color,
    });

    page.drawText(`Empresa: ${input.companyName}`, {
      x: 51,
      y: 743,
      font: bold,
      size: 8,
      color,
    });
    page.drawText(
      `CUIT: ${input.companyDocument || "—"}  ·  Caja: ${input.cashBoxName}`,
      { x: 51, y: 730, font: regular, size: 8, color },
    );

    this.cover(page, { x: 96, y: 706, width: 238, height: 15 });
    this.drawFitted(page, recipient, regular, {
      x: 101,
      y: 714,
      maxWidth: 225,
      size: 9,
      color,
    });
    this.cover(page, { x: 435, y: 706, width: 120, height: 15 });
    this.drawFitted(page, input.counterpartyDocument ?? "", regular, {
      x: 438,
      y: 714,
      maxWidth: 112,
      size: 8.5,
      color,
    });
    this.cover(page, { x: 98, y: 687, width: 455, height: 15 });
    this.drawFitted(page, input.counterpartyAddress ?? "", regular, {
      x: 101,
      y: 694,
      maxWidth: 450,
      size: 8.5,
      color,
    });

    this.cover(page, { x: 45, y: 632, width: 505, height: 17 });
    this.drawFitted(page, receivedLine, regular, {
      x: 51,
      y: 640,
      maxWidth: 490,
      size: 9.5,
      color,
    });

    this.cover(page, { x: 50, y: 589, width: 500, height: 18 });
    this.drawFitted(page, this.amountInWords(input.amount), regular, {
      x: 51,
      y: 596,
      maxWidth: 490,
      size: 8.5,
      color,
    });

    this.cover(page, { x: 50, y: 536, width: 500, height: 31 });
    page.drawText(input.description, {
      x: 51,
      y: 556,
      font: regular,
      size: 8.5,
      maxWidth: 490,
      lineHeight: 10,
      color,
    });

    this.cover(page, { x: 420, y: 502, width: 125, height: 18 });
    page.drawText(`$ ${amount}`, {
      x: 423,
      y: 510,
      font: bold,
      size: 10,
      color,
    });

    this.cover(page, { x: 450, y: 28, width: 145, height: 12 });
    page.drawText("SAE · Tesorería", {
      x: 457,
      y: 34,
      font: regular,
      size: 6.5,
      color,
    });
    this.cover(page, { x: 100, y: 482, width: 200, height: 15 });
    page.drawText(
      input.movementType === "INCOME"
        ? "FIRMA DEL CAJERO"
        : input.movementType === "EXPENSE"
          ? "FIRMA DEL RECEPTOR"
          : "FIRMA DEL RESPONSABLE",
      { x: 105, y: 490, font: regular, size: 8.5, color },
    );
    this.drawFitted(
      page,
      `Registro: ${input.createdByName} | Autorizacion: ${input.approvedByName}`,
      regular,
      {
        x: 51,
        y: 458,
        maxWidth: 490,
        size: 7.5,
        color,
      },
    );

    pdf.setTitle(`${title} ${input.receiptNumber}`);
    pdf.setAuthor(input.companyName);
    pdf.setSubject("Comprobante interno de caja");
    return Buffer.from(await pdf.save({ useObjectStreams: false }));
  }

  private cover(
    page: PDFPage,
    rect: { x: number; y: number; width: number; height: number },
  ) {
    page.drawRectangle({
      ...rect,
      color: rgb(1, 1, 1),
      borderColor: rgb(1, 1, 1),
    });
  }

  private drawFitted(
    page: PDFPage,
    text: string,
    font: PDFFont,
    options: {
      x: number;
      y: number;
      maxWidth: number;
      size: number;
      color: ReturnType<typeof rgb>;
    },
  ) {
    let value = text.trim();
    let size = options.size;
    while (size > 6 && font.widthOfTextAtSize(value, size) > options.maxWidth) {
      size -= 0.5;
    }
    if (font.widthOfTextAtSize(value, size) > options.maxWidth) {
      while (
        value.length > 0 &&
        font.widthOfTextAtSize(`${value}...`, size) > options.maxWidth
      ) {
        value = value.slice(0, -1);
      }
      value = `${value}...`;
    }
    page.drawText(value, {
      x: options.x,
      y: options.y,
      font,
      size,
      color: options.color,
    });
  }

  private formatDate(value: Date) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(value);
  }

  private amountInWords(value: string) {
    const negative = value.startsWith("-");
    const [wholeText, centsText = "00"] = value.replace("-", "").split(".");
    const whole = BigInt(wholeText);
    const cents = centsText.padEnd(2, "0").slice(0, 2);
    const pesos = this.integerInWords(whole);
    const normalizedPesos =
      whole === 1n
        ? "un"
        : pesos.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
    const amountLabel = whole === 1n ? "peso" : "pesos";
    return `${negative ? "menos " : ""}${normalizedPesos} ${amountLabel} con ${cents}/100`;
  }

  private integerInWords(value: bigint): string {
    if (value === 0n) return "cero";
    const groups: number[] = [];
    let rest = value;
    while (rest > 0n) {
      groups.push(Number(rest % 1000n));
      rest /= 1000n;
    }
    const parts: string[] = [];
    for (let index = groups.length - 1; index >= 0; index--) {
      const group = groups[index];
      if (group === 0) continue;
      if (index === 0) {
        parts.push(this.underThousand(group));
      } else if (index === 1) {
        parts.push(group === 1 ? "mil" : `${this.underThousand(group)} mil`);
      } else if (index === 2) {
        parts.push(
          group === 1
            ? "un millón"
            : `${this.underThousand(group)} millones`,
        );
      } else if (index === 3) {
        parts.push(
          group === 1
            ? "mil millones"
            : `${this.underThousand(group)} mil millones`,
        );
      } else {
        parts.push(
          group === 1 ? "un billón" : `${this.underThousand(group)} billones`,
        );
      }
    }
    return parts.join(" ");
  }

  private underThousand(value: number): string {
    const units = [
      "cero",
      "uno",
      "dos",
      "tres",
      "cuatro",
      "cinco",
      "seis",
      "siete",
      "ocho",
      "nueve",
    ];
    const special: Record<number, string> = {
      10: "diez",
      11: "once",
      12: "doce",
      13: "trece",
      14: "catorce",
      15: "quince",
      16: "dieciséis",
      17: "diecisiete",
      18: "dieciocho",
      19: "diecinueve",
      20: "veinte",
      21: "veintiuno",
      22: "veintidós",
      23: "veintitrés",
      24: "veinticuatro",
      25: "veinticinco",
      26: "veintiséis",
      27: "veintisiete",
      28: "veintiocho",
      29: "veintinueve",
    };
    const tens = [
      "",
      "",
      "veinte",
      "treinta",
      "cuarenta",
      "cincuenta",
      "sesenta",
      "setenta",
      "ochenta",
      "noventa",
    ];
    const hundreds = [
      "",
      "ciento",
      "doscientos",
      "trescientos",
      "cuatrocientos",
      "quinientos",
      "seiscientos",
      "setecientos",
      "ochocientos",
      "novecientos",
    ];
    if (value < 10) return units[value];
    if (special[value]) return special[value];
    if (value < 100) {
      const remainder = value % 10;
      return remainder
        ? `${tens[Math.floor(value / 10)]} y ${units[remainder]}`
        : tens[Math.floor(value / 10)];
    }
    if (value === 100) return "cien";
    const remainder = value % 100;
    return remainder
      ? `${hundreds[Math.floor(value / 100)]} ${this.underThousand(remainder)}`
      : hundreds[Math.floor(value / 100)];
  }
}
