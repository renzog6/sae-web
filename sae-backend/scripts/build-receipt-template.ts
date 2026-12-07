/**
 * Genera `assets/template_recibo_caja.pdf`: hoja A4 con el recibo de caja en
 * la mitad superior y la inferior en blanco.
 *
 * El diseño fijo (recuadros, líneas, etiquetas) queda dibujado en la página.
 * Los datos de cada recibo son campos de formulario que
 * `CashReceiptPdfService` completa y aplana al pedir el recibo, igual que la
 * notificación de vacaciones.
 *
 * Campos: titulo, numero, fecha, etiquetaContraparte, contraparte,
 * documento, domicilio, empresa, sumaEnLetras, concepto, categoria, total.
 *
 * Uso: npx tsx scripts/build-receipt-template.ts
 * La plantilla también se puede editar a mano (por ejemplo con Acrobat o
 * LibreOffice Draw) siempre que se mantengan los nombres de los campos.
 */
import { writeFileSync } from "fs";
import * as path from "path";
import {
  PDFDocument,
  PDFFont,
  StandardFonts,
  TextAlignment,
  rgb,
  type RGB,
} from "pdf-lib";

const A4 = { width: 595.28, height: 841.89 };
/** El recibo ocupa la mitad superior: todo se dibuja desde esta altura */
const BASE = A4.height / 2;
const MARGIN = 40;
const RIGHT = A4.width - MARGIN;
const CONTENT_WIDTH = RIGHT - MARGIN;
const VALUE_X = MARGIN + 100;

const INK = rgb(0.11, 0.14, 0.2);
const NAVY = rgb(0.09, 0.22, 0.38);
const MUTED = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.8, 0.82, 0.86);
const SOFT = rgb(0.955, 0.96, 0.97);

/** Coordenada vertical dentro de la mitad superior (0 = mitad de la hoja) */
const y = (value: number) => BASE + value;

async function main() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([A4.width, A4.height]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const form = pdf.getForm();

  const label = (text: string, x: number, at: number, size = 7.5, font = regular) =>
    page.drawText(text, { x, y: y(at), size, font, color: MUTED });

  const field = (
    name: string,
    rect: { x: number; y: number; width: number; height: number },
    options: {
      font?: PDFFont;
      size: number;
      color?: RGB;
      align?: TextAlignment;
      multiline?: boolean;
    },
  ) => {
    const text = form.createTextField(name);
    if (options.multiline) text.enableMultiline();
    text.addToPage(page, {
      x: rect.x,
      y: y(rect.y),
      width: rect.width,
      height: rect.height,
      font: options.font ?? regular,
      textColor: options.color ?? INK,
      backgroundColor: undefined,
      borderColor: undefined,
      borderWidth: 0,
    });
    text.setFontSize(options.size);
    if (options.align !== undefined) text.setAlignment(options.align);
  };

  // Título y recuadro de número y fecha
  field("titulo", { x: MARGIN - 2, y: 343, width: 315, height: 28 }, {
    font: bold,
    size: 18,
    color: NAVY,
  });
  const boxX = RIGHT - 200;
  page.drawRectangle({
    x: boxX,
    y: y(333.5),
    width: 200,
    height: 50,
    color: SOFT,
    borderColor: LINE,
    borderWidth: 0.8,
  });
  label("N.º", boxX + 12, 363.5);
  field("numero", { x: boxX + 46, y: 357, width: 145, height: 18 }, { font: bold, size: 11 });
  label("FECHA", boxX + 12, 345.5);
  field("fecha", { x: boxX + 46, y: 339, width: 90, height: 18 }, { size: 10.5 });
  label("ORIGINAL", boxX + 200 - 12 - bold.widthOfTextAtSize("ORIGINAL", 6.5), 345.5, 6.5, bold);

  page.drawLine({
    start: { x: MARGIN, y: y(315.5) },
    end: { x: RIGHT, y: y(315.5) },
    thickness: 0.8,
    color: LINE,
  });

  // Contraparte
  field("etiquetaContraparte", { x: MARGIN - 2, y: 286, width: 98, height: 14 }, {
    size: 7.5,
    color: MUTED,
  });
  field("contraparte", { x: VALUE_X - 2, y: 283, width: RIGHT - VALUE_X + 2, height: 19 }, {
    font: bold,
    size: 12,
  });
  label("CUIT / CUIL / DNI", MARGIN, 273.5);
  field("documento", { x: VALUE_X - 2, y: 267, width: 140, height: 17 }, { size: 10 });
  label("DOMICILIO", MARGIN + 260, 273.5);
  field("domicilio", { x: MARGIN + 308, y: 267, width: RIGHT - MARGIN - 308, height: 17 }, {
    size: 10,
  });

  // Empresa que paga o cobra
  field("empresa", { x: MARGIN - 2, y: 237, width: CONTENT_WIDTH, height: 18 }, {
    font: bold,
    size: 10,
    color: NAVY,
  });

  // Importe en letras
  page.drawRectangle({ x: MARGIN, y: y(202.5), width: CONTENT_WIDTH, height: 26, color: SOFT });
  label("LA SUMA DE", MARGIN + 10, 211.5);
  field("sumaEnLetras", { x: VALUE_X - 2, y: 205, width: RIGHT - VALUE_X - 8, height: 19 }, {
    size: 10.5,
  });

  // Concepto, categoría y total
  const totalWidth = 160;
  const conceptWidth = CONTENT_WIDTH - (VALUE_X - MARGIN) - totalWidth - 16;
  label("EN CONCEPTO DE", MARGIN, 177.5);
  field("concepto", { x: VALUE_X - 2, y: 150, width: conceptWidth, height: 38 }, {
    size: 10.5,
    multiline: true,
  });
  field("categoria", { x: VALUE_X - 2, y: 135, width: conceptWidth, height: 15 }, {
    size: 8.5,
    color: MUTED,
  });

  page.drawRectangle({
    x: RIGHT - totalWidth,
    y: y(137.5),
    width: totalWidth,
    height: 46,
    borderColor: INK,
    borderWidth: 1.4,
  });
  label("TOTAL", RIGHT - totalWidth + 12, 169.5);
  field("total", { x: RIGHT - totalWidth + 6, y: 141, width: totalWidth - 12, height: 24 }, {
    font: bold,
    size: 17,
    align: TextAlignment.Right,
  });

  // Firma y pie
  page.drawLine({
    start: { x: MARGIN, y: y(92) },
    end: { x: MARGIN + 220, y: y(92) },
    thickness: 0.6,
    color: MUTED,
  });
  const sign = "Firma y aclaración";
  page.drawText(sign, {
    x: MARGIN + 110 - regular.widthOfTextAtSize(sign, 8) / 2,
    y: y(80),
    size: 8,
    font: regular,
    color: MUTED,
  });
  const footer = "Comprobante interno de caja. No válido como factura.";
  page.drawText(footer, {
    x: RIGHT - regular.widthOfTextAtSize(footer, 7.5),
    y: y(32),
    size: 7.5,
    font: regular,
    color: MUTED,
  });

  pdf.setTitle("Plantilla de recibo de caja");
  pdf.setCreator("SAE - Tesorería");
  pdf.setProducer("SAE");

  const out = path.join(__dirname, "..", "assets", "template_recibo_caja.pdf");
  writeFileSync(out, await pdf.save());
  console.log(`Plantilla escrita en ${out}`);
}

void main();
