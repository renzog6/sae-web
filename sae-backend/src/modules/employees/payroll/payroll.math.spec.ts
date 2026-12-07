import { activeKey, payrollTotals, periodBounds, suggestedCash } from "./payroll.math";

describe("payroll.math", () => {
  it("calcula el efectivo del ejemplo de referencia", () => {
    // Sueldo 2.600.000, depósito 1.594.149,48 y retención 473.537,37
    expect(suggestedCash("0", "2600000", "1594149.48", "473537.37").toFixed(2)).toBe(
      "532313.15",
    );
  });

  it("suma el saldo anterior y resta adelantos ya registrados", () => {
    // Saldo anterior negativo: un adelanto de 200.000 durante el mes
    expect(suggestedCash("-200000", "1000000", "600000", "0").toFixed(2)).toBe("200000.00");
  });

  it("puede quedar negativo si el neto supera lo acordado", () => {
    expect(suggestedCash("0", "1000000", "1100000", "0").toFixed(2)).toBe("-100000.00");
  });

  it("totaliza las filas", () => {
    const totals = payrollTotals([
      { previousBalance: "10", salary: "100", netDeposit: "60", judicialDeposit: "0" },
      { previousBalance: "0", salary: "200.50", netDeposit: "150", judicialDeposit: "20.25" },
    ]);
    expect(totals.salary.toFixed(2)).toBe("300.50");
    expect(totals.netDeposit.toFixed(2)).toBe("210.00");
    expect(totals.judicialDeposit.toFixed(2)).toBe("20.25");
    expect(totals.suggestedCash.toFixed(2)).toBe("80.25");
  });

  it("arma la clave y los límites del período", () => {
    expect(activeKey(3, 2026, 2)).toBe("3-2026-02");
    const { first, last } = periodBounds(2026, 2);
    expect(first.toISOString().slice(0, 10)).toBe("2026-02-01");
    expect(last.toISOString().slice(0, 10)).toBe("2026-02-28");
  });
});
