import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PDFParse } from "pdf-parse";
import { PayrollRunStatus, Prisma } from "../../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { matchSheetToEmployee } from "../employee-accounts/employee-account.spreadsheet";
import { cuilDigits, parseReceiptSummary } from "./payroll-receipts.parser";

/**
 * Importación de los netos del recibo desde el «Resumen de Sueldos» en PDF del
 * estudio contable. Sólo lee y propone: el neto de cada fila se aplica después
 * con la edición normal de la liquidación, para que el usuario lo revise.
 */
@Injectable()
export class PayrollReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(runId: number, file: Express.Multer.File | undefined) {
    if (!file?.buffer?.length) {
      throw new BadRequestException("Adjuntá el resumen de sueldos en PDF");
    }
    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      select: {
        id: true,
        companyId: true,
        status: true,
        periodYear: true,
        periodMonth: true,
        depositsRegisteredAt: true,
        company: { select: { cuit: true } },
        lines: { select: { id: true, employeeId: true, netDeposit: true } },
      },
    });
    if (!run) throw new NotFoundException("Liquidación no encontrada");
    const editable =
      run.status === PayrollRunStatus.DRAFT ||
      (run.status === PayrollRunStatus.CONFIRMED && !run.depositsRegisteredAt);
    if (!editable) {
      throw new ConflictException(
        "La liquidación ya tiene los depósitos registrados o está anulada; no se pueden cambiar los netos",
      );
    }

    const text = await this.extractText(file.buffer);
    const summary = parseReceiptSummary(text);
    if (!summary.rows.length) {
      throw new BadRequestException(
        "No se encontraron empleados en el PDF. Tiene que ser el «Resumen de Sueldos» del estudio contable, con legajo, nombre, CUIL y neto por fila.",
      );
    }

    const employees = await this.prisma.employee.findMany({
      where: { companyId: run.companyId, deletedAt: null },
      select: {
        id: true,
        status: true,
        person: { select: { firstName: true, lastName: true, cuil: true } },
      },
    });
    const byCuil = new Map(
      employees
        .filter((e) => cuilDigits(e.person.cuil).length === 11)
        .map((e) => [cuilDigits(e.person.cuil), e]),
    );
    const candidates = employees.map((e) => ({
      id: e.id,
      firstName: e.person.firstName,
      lastName: e.person.lastName,
      status: e.status,
    }));
    const employeeById = new Map(employees.map((e) => [e.id, e]));
    const lineByEmployee = new Map(run.lines.map((l) => [l.employeeId, l]));

    const rows = summary.rows.map((row) => {
      let employee = byCuil.get(cuilDigits(row.cuil));
      let matchedBy: "CUIL" | "NAME" | null = employee ? "CUIL" : null;
      if (!employee) {
        const match = matchSheetToEmployee({ title: row.name, sheetName: "" }, candidates);
        if (match.employeeId != null) {
          employee = employeeById.get(match.employeeId);
          matchedBy = "NAME";
        }
      }
      const line = employee ? lineByEmployee.get(employee.id) : undefined;
      return {
        fileNumber: row.fileNumber,
        name: row.name,
        cuil: row.cuil,
        grossWithDeductions: row.grossWithDeductions.toFixed(2),
        grossWithoutDeductions: row.grossWithoutDeductions.toFixed(2),
        familyAllowance: row.familyAllowance.toFixed(2),
        deductions: row.deductions.toFixed(2),
        net: row.net.toFixed(2),
        netMismatch: row.netMismatch,
        employeeId: employee?.id ?? null,
        employeeName: employee
          ? `${employee.person.lastName} ${employee.person.firstName}`.trim()
          : null,
        employeeCuil: employee?.person.cuil ?? null,
        matchedBy,
        lineId: line?.id ?? null,
        currentNet: line ? line.netDeposit.toFixed(2) : null,
      };
    });

    const imported = new Set(rows.map((r) => r.lineId).filter((id) => id != null));
    const net = summary.rows.reduce(
      (sum, r) => sum.plus(r.net),
      new Prisma.Decimal(0),
    );
    const warnings: string[] = [];
    if (
      summary.periodYear != null &&
      (summary.periodYear !== run.periodYear || summary.periodMonth !== run.periodMonth)
    ) {
      warnings.push(
        `El PDF es del período ${String(summary.periodMonth).padStart(2, "0")}/${summary.periodYear} y la liquidación es de ${String(run.periodMonth).padStart(2, "0")}/${run.periodYear}.`,
      );
    }
    if (
      summary.companyCuit &&
      run.company.cuit &&
      cuilDigits(summary.companyCuit) !== cuilDigits(run.company.cuit)
    ) {
      warnings.push(
        `El CUIT del PDF (${summary.companyCuit}) no es el de la empresa de la liquidación (${run.company.cuit}).`,
      );
    }
    if (summary.declaredCount != null && summary.declaredCount !== summary.rows.length) {
      warnings.push(
        `El PDF declara ${summary.declaredCount} empleados y se leyeron ${summary.rows.length}.`,
      );
    }
    if (summary.declaredNet != null && !summary.declaredNet.equals(net)) {
      warnings.push(
        `El total neto del PDF (${summary.declaredNet.toFixed(2)}) no coincide con la suma de las filas (${net.toFixed(2)}).`,
      );
    }

    return {
      data: {
        fileName: file.originalname,
        periodYear: summary.periodYear,
        periodMonth: summary.periodMonth,
        companyCuit: summary.companyCuit,
        declaredCount: summary.declaredCount,
        declaredNet: summary.declaredNet?.toFixed(2) ?? null,
        totalNet: net.toFixed(2),
        warnings,
        rows,
        /** Filas de la liquidación que no aparecen en el PDF */
        linesWithoutReceipt: run.lines.filter((l) => !imported.has(l.id)).map((l) => l.id),
      },
    };
  }

  private async extractText(buffer: Buffer): Promise<string> {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      return result.text;
    } catch {
      throw new BadRequestException("No se pudo leer el PDF");
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }
}
