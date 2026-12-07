import * as ExcelJS from "exceljs";
import {
  matchSheetToEmployee,
  readOpeningBalances,
} from "./employee-account.spreadsheet";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function workbook() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Perez J.");
  ws.getCell("B1").value = "Perez Juan Carlos - Alta: 02/08/2024";
  ws.getRow(2).values = ["ID", "Fecha", "Categoria", "M.Pago", "Detalle", "Debe", "Haber", "Saldo"];
  ws.addRow([1, utc("2026-10-16"), "Adelanto", "Deposito CA", null, 300000, null, -300000]);
  ws.addRow([2, utc("2026-10-31"), "Haberes", null, "2026-10", null, 2471629.6049, 2171629.6049]);
  ws.addRow([3, utc("2026-12-05"), "Pago", "Deposito CA", null, 1000, null, 2170629.6]);
  ws.addRow([4, null, "Adelanto", "Deposito CA", null, 300000, null, null]);
  ws.addRow([5, utc("2026-11-11"), "Pago", "Deposito CA", null, null, null, 2171629.6]);
  const other = wb.addWorksheet("Saldo");
  other.getRow(1).values = ["Chofer", "Saldo"];
  return wb;
}

describe("readOpeningBalances", () => {
  it("suma hasta el corte, redondea por ítem e informa lo que no suma", () => {
    const { sheets, skipped } = readOpeningBalances(workbook(), utc("2026-11-30"));
    expect(skipped).toEqual([
      { sheetName: "Saldo", reason: "No tiene las columnas Fecha, Debe y Haber" },
    ]);
    expect(sheets).toHaveLength(1);
    const [s] = sheets;
    expect(s.title).toBe("Perez Juan Carlos");
    expect(s.hireDate).toBe("2024-08-02");
    expect(s.balance.toFixed(2)).toBe("2171629.60");
    expect(s.sheetBalance?.toFixed(2)).toBe("2171629.60");
    expect(s.rowsCounted).toBe(2);
    expect(s.rowsWithoutDate).toBe(1);
    expect(s.rowsAfterCutoff).toBe(1);
    expect(s.lastDate).toBe("2026-10-31");
  });
});

describe("matchSheetToEmployee", () => {
  const employees = [
    { id: 1, firstName: "Alberto Higinio", lastName: "Mancuello", status: "ACTIVE" },
    { id: 2, firstName: "Alejandro Fabian", lastName: "Mancuello", status: "ACTIVE" },
    { id: 3, firstName: "Dario Antonio", lastName: "Torrez", status: "ACTIVE" },
    { id: 4, firstName: "Victor Anacleto", lastName: "Torrez", status: "TERMINATED" },
    { id: 5, firstName: "Juan", lastName: "Gomez", status: "ACTIVE" },
    { id: 6, firstName: "Juan", lastName: "Gomez", status: "ACTIVE" },
  ];

  it("usa apellido y algún nombre del título", () => {
    expect(
      matchSheetToEmployee({ title: "Mancuello Alberto", sheetName: "Mancuello A." }, employees),
    ).toEqual({ employeeId: 1, by: "TITLE" });
    expect(
      matchSheetToEmployee({ title: "Torrez Dario", sheetName: "Torrez D." }, employees),
    ).toEqual({ employeeId: 3, by: "TITLE" });
  });

  it("cae a la inicial del nombre de la hoja", () => {
    expect(
      matchSheetToEmployee({ title: "Planilla", sheetName: "Mancuello A." }, employees),
    ).toEqual({ employeeId: null, candidates: [1, 2] });
    expect(
      matchSheetToEmployee({ title: "Planilla", sheetName: "Torrez V." }, employees),
    ).toEqual({ employeeId: 4, by: "SHEET_NAME" });
  });

  it("no elige si hay empate", () => {
    expect(
      matchSheetToEmployee({ title: "Gomez Juan", sheetName: "Gomez J." }, employees),
    ).toEqual({ employeeId: null, candidates: [5, 6] });
  });
});
