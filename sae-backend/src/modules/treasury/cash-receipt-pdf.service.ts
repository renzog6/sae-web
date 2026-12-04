import { Injectable, NotFoundException } from "@nestjs/common";
import { existsSync, promises as fs } from "fs";
import * as path from "path";
import { PDFDocument, PDFFont, PDFTextField, StandardFonts } from "pdf-lib";

export interface CashReceiptPdfInput {
  receiptNumber: string;
  movementDate: Date;
  movementType: "INCOME" | "EXPENSE" | "ADJUSTMENT";
  amount: string;
  companyName: string;
  counterpartyName: string;
  counterpartyDocument?: string | null;
  counterpartyAddress?: string | null;
  description: string;
  /** Categoría o finalidad del egreso, si corresponde */
  categoryName?: string | null;
}

/** Plantilla A4: el recibo en la mitad superior y la inferior en blanco. */
export const CASH_RECEIPT_TEMPLATE = "template_recibo_caja.pdf";

/** Campos que se escriben en negrita */
const BOLD_FIELDS = new Set(["titulo", "numero", "contraparte", "empresa", "total"]);

/**
 * Recibo interno de caja. Completa los campos de
 * `assets/template_recibo_caja.pdf` con los datos del movimiento y aplana el
 * formulario, igual que la notificación de vacaciones. Se genera cada vez que
 * se pide; la plantilla se rehace con `scripts/build-receipt-template.ts`.
 */
@Injectable()
export class CashReceiptPdfService {
  private templateBytes?: Buffer;

  async generate(input: CashReceiptPdfInput): Promise<Buffer> {
    const pdf = await PDFDocument.load(await this.template());
    const form = pdf.getForm();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const partyLabel =
      input.movementType === "INCOME"
        ? "RECIBIDO DE"
        : input.movementType === "EXPENSE"
          ? "PAGADO A"
          : "RESPONSABLE";
    const companyLabel =
      input.movementType === "INCOME"
        ? "RECIBIÓ"
        : input.movementType === "EXPENSE"
          ? "RECIBÍ DE"
          : "EMPRESA";

    const values: Record<string, string> = {
      titulo: this.title(input.movementType),
      numero: input.receiptNumber,
      fecha: this.formatDate(input.movementDate),
      etiquetaContraparte: partyLabel,
      contraparte: input.counterpartyName || "-",
      documento: input.counterpartyDocument || "-",
      domicilio: input.counterpartyAddress || "-",
      empresa: `${companyLabel}: ${input.companyName}`,
      sumaEnLetras: this.capitalize(this.amountInWords(input.amount)),
      concepto: input.description || "-",
      categoria: input.categoryName ? `Categoría: ${input.categoryName}` : "",
      total: `$ ${this.formatAmount(input.amount)}`,
    };

    for (const [name, value] of Object.entries(values)) {
      let field: PDFTextField;
      try {
        field = form.getTextField(name);
      } catch {
        // Campo que no está en la plantilla: se omite en vez de fallar
        continue;
      }
      const font = BOLD_FIELDS.has(name) ? bold : regular;
      this.fill(field, value, font);
    }
    form.flatten();

    const title = this.title(input.movementType);
    pdf.setTitle(`${title} ${input.receiptNumber}`);
    pdf.setAuthor(input.companyName);
    pdf.setSubject("Comprobante interno de caja");
    pdf.setCreator("SAE - Tesorería");
    pdf.setProducer("SAE");
    pdf.setCreationDate(input.movementDate);
    return Buffer.from(await pdf.save());
  }

  private async template() {
    if (this.templateBytes) return this.templateBytes;
    const templatePath = path.join(process.cwd(), "assets", CASH_RECEIPT_TEMPLATE);
    if (!existsSync(templatePath)) {
      throw new NotFoundException(`No se encontró la plantilla PDF en: ${templatePath}`);
    }
    this.templateBytes = await fs.readFile(templatePath);
    return this.templateBytes;
  }

  private title(type: CashReceiptPdfInput["movementType"]) {
    return type === "INCOME"
      ? "RECIBO"
      : type === "EXPENSE"
        ? "ORDEN DE PAGO / RECIBO"
        : "COMPROBANTE DE AJUSTE";
  }

  /**
   * Escribe el valor en el campo con su fuente: una línea se achica hasta
   * entrar en el ancho y, si no alcanza, se corta; los campos multilínea se
   * parten en las líneas que entran en el alto.
   */
  private fill(field: PDFTextField, raw: string, font: PDFFont) {
    const widget = field.acroField.getWidgets()[0];
    const { width, height } = widget.getRectangle();
    const available = width - 4;
    const size = this.fontSize(field);
    let value = this.encodable(raw, font).replace(/\s+/g, " ").trim();

    if (field.isMultiline()) {
      const maxLines = Math.max(1, Math.floor((height - 2) / (size * 1.2)));
      value = this.wrap(value, font, size, available, maxLines).join("\n");
      field.setText(value);
      field.updateAppearances(font);
      return;
    }

    let fontSize = size;
    const min = Math.max(6, size * 0.75);
    while (fontSize > min && font.widthOfTextAtSize(value, fontSize) > available) {
      fontSize -= 0.25;
    }
    if (font.widthOfTextAtSize(value, fontSize) > available) {
      while (value && font.widthOfTextAtSize(`${value}…`, fontSize) > available) {
        value = value.slice(0, -1);
      }
      value = `${value.trimEnd()}…`;
    }
    if (fontSize !== size) field.setFontSize(fontSize);
    field.setText(value);
    field.updateAppearances(font);
  }

  /** Tamaño de letra que la plantilla define en el campo (`/DA`) */
  private fontSize(field: PDFTextField) {
    const da = field.acroField.getDefaultAppearance() ?? "";
    const match = /(\d+(?:\.\d+)?)\s+Tf/.exec(da);
    return match ? Number(match[1]) : 10;
  }

  private wrap(value: string, font: PDFFont, size: number, maxWidth: number, maxLines: number) {
    const words = value.split(" ");
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = kept[maxLines - 1];
      while (last && font.widthOfTextAtSize(`${last}…`, size) > maxWidth) {
        last = last.slice(0, -1);
      }
      kept[maxLines - 1] = `${last.trimEnd()}…`;
      return kept;
    }
    return lines.map((line) => {
      let value = line;
      while (value.length > 1 && font.widthOfTextAtSize(value, size) > maxWidth) {
        value = value.slice(0, -1);
      }
      return value === line ? line : `${value}…`;
    });
  }

  /** Las fuentes estándar usan WinAnsi: lo que no entra se aproxima o se quita. */
  private encodable(raw: string, font: PDFFont) {
    const supported = new Set(font.getCharacterSet());
    let out = "";
    for (const char of raw ?? "") {
      const code = char.codePointAt(0)!;
      if (supported.has(code)) {
        out += char;
        continue;
      }
      if (/\s/.test(char)) {
        out += " ";
        continue;
      }
      const base = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      if ([...base].every((c) => supported.has(c.codePointAt(0)!))) out += base;
    }
    return out;
  }

  private formatAmount(value: string) {
    const negative = value.trim().startsWith("-");
    const [whole, cents = "00"] = value.trim().replace("-", "").split(".");
    const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${negative ? "-" : ""}${grouped},${cents.padEnd(2, "0").slice(0, 2)}`;
  }

  private formatDate(value: Date) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(value);
  }

  private capitalize(value: string) {
    return value.charAt(0).toUpperCase() + value.slice(1);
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
    // «un millón de pesos», «dos millones de pesos»
    const amountLabel =
      whole === 1n
        ? "peso"
        : whole >= 1_000_000n && whole % 1_000_000n === 0n
          ? "de pesos"
          : "pesos";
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
        parts.push(group === 1 ? "mil" : `${this.thousandsPrefix(group)} mil`);
      } else if (index === 2) {
        parts.push(
          group === 1 ? "un millón" : `${this.thousandsPrefix(group)} millones`,
        );
      } else if (index === 3) {
        parts.push(
          group === 1 ? "mil millones" : `${this.thousandsPrefix(group)} mil millones`,
        );
      } else {
        parts.push(
          group === 1 ? "un billón" : `${this.thousandsPrefix(group)} billones`,
        );
      }
    }
    return parts.join(" ");
  }

  /** «veintiún mil», «treinta y un millones»: el uno se apocopa ante mil/millón. */
  private thousandsPrefix(group: number) {
    return this.underThousand(group)
      .replace(/veintiuno$/, "veintiún")
      .replace(/uno$/, "un");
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
