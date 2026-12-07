import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as ExcelJS from "exceljs";
import {
  EmployeeAccountCategory,
  EmployeeStatus,
  Prisma,
} from "../../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { BalancesQueryDto } from "./dto/balances-query.dto";
import {
  CreateOpeningBalancesDto,
  OpeningBalancesPreviewDto,
} from "./dto/opening-balances.dto";
import { lockEmployees } from "./employee-account.lock";
import { parseDateOnly, resolveSides, todayDateOnly } from "./employee-account.math";
import {
  matchSheetToEmployee,
  readOpeningBalances,
} from "./employee-account.spreadsheet";
import { EmployeeBalancesExcelService } from "./employee-balances-excel.service";

const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  ACTIVE: "Activo",
  SUSPENDED: "Suspendido",
  TERMINATED: "Baja",
};

/** Saldo inicial activo: ni reversado ni reversa */
const ACTIVE_OPENING: Prisma.EmployeeAccountEntryWhereInput = {
  category: EmployeeAccountCategory.SALDO_INICIAL,
  reversalOfId: null,
  reversal: { is: null },
};

/**
 * Saldos de todos los empleados de una empresa y carga del saldo inicial
 * desde la planilla (fase D de PLAN-NOMINA-CUENTAS-CORRIENTES.md).
 */
@Injectable()
export class EmployeeBalancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly excel: EmployeeBalancesExcelService,
  ) {}

  // ── Saldos ───────────────────────────────────────────────────────────

  async findBalances(query: BalancesQueryDto) {
    const result = await this.buildBalances(query);
    return {
      data: {
        companyId: query.companyId,
        date: result.date.toISOString().slice(0, 10),
        totals: {
          inFavorOfEmployees: result.inFavorOfEmployees.toFixed(2),
          inFavorOfCompany: result.inFavorOfCompany.toFixed(2),
          net: result.net.toFixed(2),
        },
        rows: result.rows.map((r) => ({
          ...r,
          balance: r.balance.toFixed(2),
          lastEntryDate: r.lastEntryDate?.toISOString().slice(0, 10) ?? null,
        })),
      },
    };
  }

  async exportBalances(query: BalancesQueryDto, userId: number) {
    const [result, company, user] = await Promise.all([
      this.buildBalances(query),
      this.prisma.company.findUnique({
        where: { id: query.companyId },
        select: { name: true, businessName: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, username: true },
      }),
    ]);
    const buffer = await this.excel.build({
      companyName: company?.businessName ?? company?.name ?? "",
      date: result.date,
      generatedBy: user?.name ?? user?.username ?? "Usuario",
      totalInFavorOfEmployees: result.inFavorOfEmployees.toNumber(),
      totalInFavorOfCompany: result.inFavorOfCompany.toNumber(),
      netBalance: result.net.toNumber(),
      rows: result.rows.map((r) => ({
        employeeCode: r.employeeCode,
        name: r.name,
        cuil: r.cuil,
        status: STATUS_LABELS[r.status],
        lastEntryDate: r.lastEntryDate,
        balance: r.balance.toNumber(),
      })),
    });
    return {
      buffer,
      fileName: `saldos-empleados-${result.date.toISOString().slice(0, 10)}.xlsx`,
    };
  }

  private async buildBalances(query: BalancesQueryDto) {
    await this.requireCompany(query.companyId);
    const date = query.date ? parseDateOnly(query.date) : todayDateOnly();
    const dateExclusive = new Date(date.getTime() + DAY_MS);

    const [employees, sums, openings] = await Promise.all([
      this.prisma.employee.findMany({
        where: { companyId: query.companyId, deletedAt: null },
        select: {
          id: true,
          employeeCode: true,
          status: true,
          person: { select: { firstName: true, lastName: true, cuil: true } },
        },
      }),
      this.prisma.employeeAccountEntry.groupBy({
        by: ["employeeId"],
        where: { companyId: query.companyId, date: { lt: dateExclusive } },
        _sum: { debit: true, credit: true },
        _max: { date: true },
        _count: { _all: true },
      }),
      this.prisma.employeeAccountEntry.findMany({
        where: { companyId: query.companyId, ...ACTIVE_OPENING },
        select: { employeeId: true },
      }),
    ]);
    const sumByEmployee = new Map(sums.map((s) => [s.employeeId, s]));
    const withOpening = new Set(openings.map((o) => o.employeeId));

    const rows = employees
      .map((e) => {
        const s = sumByEmployee.get(e.id);
        const balance = new Prisma.Decimal(s?._sum.credit ?? 0).minus(s?._sum.debit ?? 0);
        return {
          employeeId: e.id,
          employeeCode: e.employeeCode,
          name: `${e.person.lastName} ${e.person.firstName}`.trim(),
          cuil: e.person.cuil,
          status: e.status,
          balance,
          entries: s?._count._all ?? 0,
          lastEntryDate: s?._max.date ?? null,
          hasOpeningBalance: withOpening.has(e.id),
        };
      })
      .filter(
        (r) =>
          r.status !== EmployeeStatus.TERMINATED ||
          query.includeTerminated ||
          !r.balance.isZero(),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "es"));

    let inFavorOfEmployees = new Prisma.Decimal(0);
    let inFavorOfCompany = new Prisma.Decimal(0);
    for (const r of rows) {
      if (r.balance.isPositive()) inFavorOfEmployees = inFavorOfEmployees.plus(r.balance);
      else inFavorOfCompany = inFavorOfCompany.plus(r.balance);
    }
    return {
      date,
      rows,
      inFavorOfEmployees,
      inFavorOfCompany,
      net: inFavorOfEmployees.plus(inFavorOfCompany),
    };
  }

  // ── Saldo inicial desde la planilla ──────────────────────────────────

  /**
   * Lee la planilla y propone el saldo de cada hoja a la fecha de corte, con el
   * empleado que le corresponde. No escribe nada.
   */
  async previewOpeningBalances(
    file: Express.Multer.File | undefined,
    dto: OpeningBalancesPreviewDto,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException("Adjuntá la planilla en formato .xlsx");
    }
    await this.requireCompany(dto.companyId);
    const cutoff = parseDateOnly(dto.cutoffDate);

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException(
        "No se pudo leer el archivo; tiene que ser una planilla .xlsx",
      );
    }
    const { sheets, skipped } = readOpeningBalances(workbook, cutoff);
    if (!sheets.length) {
      throw new BadRequestException(
        "La planilla no tiene hojas con las columnas Fecha, Debe y Haber",
      );
    }

    const employees = await this.prisma.employee.findMany({
      where: { companyId: dto.companyId, deletedAt: null },
      select: {
        id: true,
        employeeCode: true,
        status: true,
        person: { select: { firstName: true, lastName: true, cuil: true } },
      },
    });
    const candidates = employees.map((e) => ({
      id: e.id,
      firstName: e.person.firstName,
      lastName: e.person.lastName,
      status: e.status,
    }));

    const [openings, entryCounts] = await Promise.all([
      this.prisma.employeeAccountEntry.findMany({
        where: { companyId: dto.companyId, ...ACTIVE_OPENING },
        select: { employeeId: true, date: true, credit: true, debit: true },
      }),
      this.prisma.employeeAccountEntry.groupBy({
        by: ["employeeId"],
        where: { companyId: dto.companyId },
        _count: { _all: true },
        _min: { date: true },
      }),
    ]);
    const openingByEmployee = new Map(openings.map((o) => [o.employeeId, o]));
    const countByEmployee = new Map(entryCounts.map((c) => [c.employeeId, c]));

    const matched = sheets.map((sheet) => ({
      sheet,
      match: matchSheetToEmployee(sheet, candidates),
    }));
    const timesMatched = new Map<number, number>();
    for (const { match } of matched) {
      if (match.employeeId != null) {
        timesMatched.set(match.employeeId, (timesMatched.get(match.employeeId) ?? 0) + 1);
      }
    }

    return {
      data: {
        cutoffDate: dto.cutoffDate,
        fileName: file.originalname,
        employees: employees
          .map((e) => ({
            id: e.id,
            employeeCode: e.employeeCode,
            name: `${e.person.lastName} ${e.person.firstName}`.trim(),
            cuil: e.person.cuil,
            status: e.status,
            hasOpeningBalance: openingByEmployee.has(e.id),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
        sheets: matched.map(({ sheet, match }) => {
          const employeeId = match.employeeId;
          const opening = employeeId != null ? openingByEmployee.get(employeeId) : undefined;
          const existing = employeeId != null ? countByEmployee.get(employeeId) : undefined;
          return {
            sheetName: sheet.sheetName,
            title: sheet.title,
            hireDate: sheet.hireDate,
            balance: sheet.balance.toFixed(2),
            sheetBalance: sheet.sheetBalance?.toFixed(2) ?? null,
            rowsCounted: sheet.rowsCounted,
            rowsWithoutDate: sheet.rowsWithoutDate,
            rowsAfterCutoff: sheet.rowsAfterCutoff,
            firstDate: sheet.firstDate,
            lastDate: sheet.lastDate,
            employeeId,
            matchedBy: "by" in match ? match.by : null,
            candidateIds: "candidates" in match ? match.candidates : [],
            duplicateMatch: employeeId != null && (timesMatched.get(employeeId) ?? 0) > 1,
            existingOpening: opening
              ? {
                  date: opening.date.toISOString().slice(0, 10),
                  amount: new Prisma.Decimal(opening.credit)
                    .minus(opening.debit)
                    .toFixed(2),
                }
              : null,
            existingEntries: existing?._count._all ?? 0,
            firstEntryDate: existing?._min.date?.toISOString().slice(0, 10) ?? null,
          };
        }),
        skipped,
      },
    };
  }

  /**
   * Registra el saldo inicial de varios empleados en una sola transacción. Un
   * empleado con saldo inicial vigente rechaza toda la carga (409).
   */
  async createOpeningBalances(dto: CreateOpeningBalancesDto, userId: number) {
    await this.requireCompany(dto.companyId);
    const date = parseDateOnly(dto.date);
    if (date > todayDateOnly()) {
      throw new BadRequestException("El saldo inicial no puede tener fecha futura");
    }
    const ids = dto.items.map((i) => i.employeeId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException("Hay empleados repetidos en la carga");
    }
    const items = dto.items.map((item) => ({
      employeeId: item.employeeId,
      ...resolveSides(EmployeeAccountCategory.SALDO_INICIAL, item.amount),
    }));
    const detail = dto.detail?.trim() || `Saldo al ${this.formatDate(date)}`;

    return this.prisma.$transaction(async (tx) => {
      await lockEmployees(tx, ids);
      const employees = await tx.employee.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          companyId: true,
          deletedAt: true,
          person: { select: { firstName: true, lastName: true } },
        },
      });
      const foreign = employees.filter(
        (e) => e.companyId !== dto.companyId || e.deletedAt != null,
      );
      if (foreign.length) {
        throw new BadRequestException(
          `No son empleados de la empresa: ${foreign.map((e) => this.employeeName(e)).join(", ")}`,
        );
      }

      const existing = await tx.employeeAccountEntry.findMany({
        where: { employeeId: { in: ids }, ...ACTIVE_OPENING },
        select: { employeeId: true },
      });
      if (existing.length) {
        const names = employees
          .filter((e) => existing.some((x) => x.employeeId === e.id))
          .map((e) => this.employeeName(e));
        throw new ConflictException(
          `Ya tienen saldo inicial: ${names.join(", ")}. Reversalo desde la cuenta corriente antes de volver a cargarlo.`,
        );
      }

      await tx.employeeAccountEntry.createMany({
        data: items.map((item) => ({
          employeeId: item.employeeId,
          companyId: dto.companyId,
          date,
          category: EmployeeAccountCategory.SALDO_INICIAL,
          detail,
          debit: item.debit,
          credit: item.credit,
          createdById: userId,
        })),
      });
      return { data: { created: items.length, date: dto.date } };
    });
  }

  // ── Auxiliares ───────────────────────────────────────────────────────

  private async requireCompany(companyId: number) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!company) throw new NotFoundException("Empresa no encontrada");
  }

  private employeeName(e: { id: number; person: { firstName: string; lastName: string } }) {
    return `${e.person.lastName} ${e.person.firstName}`.trim();
  }

  private formatDate(value: Date) {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(value);
  }
}
