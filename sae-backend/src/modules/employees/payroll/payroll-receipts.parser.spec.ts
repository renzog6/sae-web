import { parseReceiptSummary } from "./payroll-receipts.parser";

// Texto como lo extrae pdf-parse del «Resumen de Sueldos» del estudio contable
const TEXT = [
  "Resumen de Sueldos",
  "11/2026\tMensual\tPeríodo:",
  "Empresa:",
  "Legajo Apellido y Nombre CUIL",
  "30-71070350-3\tCUIT:",
  "0000003 PEREZ JUAN CARLOS 20-11111111-1 1,861,607.06 253,980.14 0.00 700,245.52 0.00 0.00 0.00 1,415,341.68",
  "0000040 GOMEZ, LUIS ALBERTO 20-22222222-2 1,398,403.90 0.00 0.00 600,656.85 0.00 0.00 0.00 797,747.05",
  "0000041 ROJAS ANA 27-33333333-3 1,000.00 0.00 0.00 100.00 0.00 0.00 0.00 800.00",
  "2,400,011.00 253,980.14 0.00 1,301,002.37 0.00 0.00 0.00 2,213,888.73\tTotales:\t3\tPers.Afec.:\tTotal General:",
].join("\n");

describe("parseReceiptSummary", () => {
  const summary = parseReceiptSummary(TEXT);

  it("lee el encabezado", () => {
    expect(summary.periodYear).toBe(2026);
    expect(summary.periodMonth).toBe(11);
    expect(summary.companyCuit).toBe("30-71070350-3");
  });

  it("lee una fila por empleado con el neto al final", () => {
    expect(summary.rows).toHaveLength(3);
    const [first, second] = summary.rows;
    expect(first).toMatchObject({
      fileNumber: "0000003",
      name: "PEREZ JUAN CARLOS",
      cuil: "20-11111111-1",
      netMismatch: false,
    });
    expect(first.net.toFixed(2)).toBe("1415341.68");
    expect(second.name).toBe("GOMEZ, LUIS ALBERTO");
    expect(second.net.toFixed(2)).toBe("797747.05");
  });

  it("marca la fila cuyo neto no cierra", () => {
    expect(summary.rows[2].netMismatch).toBe(true);
  });

  it("lee los totales declarados", () => {
    expect(summary.declaredCount).toBe(3);
    expect(summary.declaredNet?.toFixed(2)).toBe("2213888.73");
  });
});
