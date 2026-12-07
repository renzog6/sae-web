import { BadRequestException } from "@nestjs/common";
import { Prisma } from "../../../../generated/prisma/client";
import {
  parseDateOnly,
  resolveSides,
  runningBalances,
  todayDateOnly,
} from "./employee-account.math";

const d = (v: string | number) => new Prisma.Decimal(v);

describe("employee-account.math", () => {
  describe("resolveSides", () => {
    it("haberes van al haber", () => {
      const r = resolveSides("HABERES", "2600000");
      expect(r.credit.toFixed(2)).toBe("2600000.00");
      expect(r.debit.toFixed(2)).toBe("0.00");
    });

    it("pagos, adelantos y descuentos van al debe", () => {
      for (const cat of ["PAGO", "ADELANTO", "DESCUENTO"] as const) {
        const r = resolveSides(cat, "100.5");
        expect(r.debit.toFixed(2)).toBe("100.50");
        expect(r.credit.isZero()).toBe(true);
      }
    });

    it("rechaza importes negativos en categorías de lado fijo", () => {
      expect(() => resolveSides("PAGO", "-10")).toThrow(BadRequestException);
    });

    it("ajuste y saldo inicial usan el signo", () => {
      expect(resolveSides("AJUSTE", "-50").debit.toFixed(2)).toBe("50.00");
      expect(resolveSides("SALDO_INICIAL", "75").credit.toFixed(2)).toBe("75.00");
    });

    it("rechaza el cero", () => {
      expect(() => resolveSides("AJUSTE", "0")).toThrow(BadRequestException);
    });
  });

  describe("runningBalances", () => {
    it("reproduce el ejemplo: haberes, depósitos y efectivo", () => {
      const entries = [
        { debit: d(0), credit: d("2600000.00") },
        { debit: d("1594149.48"), credit: d(0) },
        { debit: d("473537.37"), credit: d(0) },
        { debit: d("530000.00"), credit: d(0) },
      ];
      const r = runningBalances(d(0), entries);
      expect(r.rows.map((x) => x.balance.toFixed(2))).toEqual([
        "2600000.00",
        "1005850.52",
        "532313.15",
        "2313.15",
      ]);
      expect(r.totalDebit.toFixed(2)).toBe("2597686.85");
      expect(r.totalCredit.toFixed(2)).toBe("2600000.00");
      expect(r.closingBalance.toFixed(2)).toBe("2313.15");
    });

    it("parte del saldo inicial", () => {
      const r = runningBalances(d("-300000"), [{ debit: d(0), credit: d("300000") }]);
      expect(r.closingBalance.toFixed(2)).toBe("0.00");
    });
  });

  describe("fechas", () => {
    it("acepta fechas válidas y rechaza inexistentes", () => {
      expect(parseDateOnly("2026-12-07").toISOString()).toBe("2026-12-07T00:00:00.000Z");
      expect(() => parseDateOnly("2026-02-30")).toThrow(BadRequestException);
    });

    it("hoy se calcula en hora argentina", () => {
      // 02:00 UTC del 8/12 sigue siendo 7/12 en Argentina (UTC-3)
      expect(todayDateOnly(new Date("2026-12-08T02:00:00Z")).toISOString()).toBe(
        "2026-12-07T00:00:00.000Z",
      );
    });
  });
});
