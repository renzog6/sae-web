import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  EmployeeAccountCategory,
  HistoryType,
  Prisma,
  SeverityLevel,
} from "../../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { AccountRangeQueryDto } from "./dto/account-range-query.dto";
import { CreateAccountEntryDto } from "./dto/create-account-entry.dto";
import { CreateEmployeeSalaryDto } from "./dto/create-employee-salary.dto";
import { ReverseAccountEntryDto } from "./dto/reverse-account-entry.dto";
import { UpdatePaymentInfoDto } from "./dto/update-payment-info.dto";
import { lockEmployees } from "./employee-account.lock";
import {
  CATEGORIES_WITH_PAYMENT_METHOD,
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
} from "./employee-account.constants";
import {
  parseDateOnly,
  resolveSides,
  runningBalances,
  todayDateOnly,
} from "./employee-account.math";
import { EmployeeAccountExcelService } from "./employee-account-excel.service";

const DAY_MS = 24 * 60 * 60 * 1000;

const ENTRY_INCLUDE = {
  createdBy: { select: { id: true, name: true, username: true } },
  reversal: { select: { id: true } },
  payrollLine: { select: { runId: true } },
  paymentOrder: { select: { id: true, number: true, status: true } },
} satisfies Prisma.EmployeeAccountEntryInclude;

/**
 * Cuenta corriente del personal y sueldo acordado (fase A de
 * PLAN-NOMINA-CUENTAS-CORRIENTES.md). Los movimientos no se editan ni se
 * borran: se corrigen con una reversa. El saldo siempre se calcula.
 */
@Injectable()
export class EmployeeAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly excel: EmployeeAccountExcelService,
  ) {}

  // ── Sueldo acordado ──────────────────────────────────────────────────

  async findSalaries(employeeId: number) {
    await this.requireEmployee(employeeId);
    const salaries = await this.prisma.employeeSalary.findMany({
      where: { employeeId },
      include: { createdBy: { select: { id: true, name: true, username: true } } },
      orderBy: { effectiveFrom: "desc" },
    });
    const today = todayDateOnly();
    const current = salaries.find((s) => s.effectiveFrom <= today) ?? null;
    return { data: { current, history: salaries } };
  }

  async createSalary(
    employeeId: number,
    dto: CreateEmployeeSalaryDto,
    userId: number,
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) {
      throw new BadRequestException("El sueldo debe ser mayor que cero");
    }
    const effectiveFrom = parseDateOnly(dto.effectiveFrom);
    await this.requireEmployee(employeeId);

    return this.prisma.$transaction(async (tx) => {
      await this.lockEmployee(tx, employeeId);
      const duplicate = await tx.employeeSalary.findUnique({
        where: { employeeId_effectiveFrom: { employeeId, effectiveFrom } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(
          "Ya hay un sueldo cargado con esa fecha de vigencia",
        );
      }
      const previous = await tx.employeeSalary.findFirst({
        where: { employeeId, effectiveFrom: { lt: effectiveFrom } },
        orderBy: { effectiveFrom: "desc" },
      });
      const salary = await tx.employeeSalary.create({
        data: {
          employeeId,
          amount,
          effectiveFrom,
          reason: dto.reason?.trim() || null,
          createdById: userId,
        },
      });
      await tx.historyLog.create({
        data: {
          title: "Cambio de sueldo acordado",
          description: [
            `Sueldo ${this.money(amount)} vigente desde ${this.formatDate(effectiveFrom)}`,
            previous ? `(antes ${this.money(previous.amount)})` : null,
            salary.reason ? `— ${salary.reason}` : null,
          ]
            .filter(Boolean)
            .join(" "),
          type: HistoryType.EMPLOYEE_SALARY_CHANGE,
          severity: SeverityLevel.INFO,
          eventDate: new Date(),
          employeeId,
          metadata: JSON.stringify({
            salaryId: salary.id,
            amount: amount.toFixed(2),
            effectiveFrom: dto.effectiveFrom,
            previousAmount: previous?.amount.toFixed(2) ?? null,
            userId,
          }),
        },
      });
      return { data: salary };
    });
  }

  /** Sólo se puede eliminar el último sueldo cargado (para corregir un error de carga). */
  async deleteSalary(employeeId: number, salaryId: number, userId: number) {
    await this.requireEmployee(employeeId);
    return this.prisma.$transaction(async (tx) => {
      await this.lockEmployee(tx, employeeId);
      const salary = await tx.employeeSalary.findFirst({
        where: { id: salaryId, employeeId },
      });
      if (!salary) throw new NotFoundException("Sueldo no encontrado");
      const latest = await tx.employeeSalary.findFirst({
        where: { employeeId },
        orderBy: { effectiveFrom: "desc" },
        select: { id: true },
      });
      if (latest?.id !== salary.id) {
        throw new ConflictException(
          "Sólo se puede eliminar el último sueldo cargado",
        );
      }
      await tx.employeeSalary.delete({ where: { id: salary.id } });
      await tx.historyLog.create({
        data: {
          title: "Sueldo acordado eliminado",
          description: `Se eliminó el sueldo ${this.money(salary.amount)} vigente desde ${this.formatDate(salary.effectiveFrom)}`,
          type: HistoryType.EMPLOYEE_SALARY_CHANGE,
          severity: SeverityLevel.WARNING,
          eventDate: new Date(),
          employeeId,
          metadata: JSON.stringify({
            deletedSalaryId: salary.id,
            amount: salary.amount.toFixed(2),
            effectiveFrom: salary.effectiveFrom.toISOString().slice(0, 10),
            userId,
          }),
        },
      });
      return { data: { id: salary.id } };
    });
  }

  // ── Cuenta corriente ─────────────────────────────────────────────────

  async findAccount(employeeId: number, range: AccountRangeQueryDto) {
    const employee = await this.requireEmployee(employeeId);
    const statement = await this.buildStatement(employeeId, range);
    const [currentTotals, salaries] = await Promise.all([
      this.prisma.employeeAccountEntry.aggregate({
        where: { employeeId },
        _sum: { debit: true, credit: true },
      }),
      this.findSalaries(employeeId),
    ]);
    const currentBalance = new Prisma.Decimal(currentTotals._sum.credit ?? 0).minus(
      currentTotals._sum.debit ?? 0,
    );

    return {
      data: {
        employee: {
          id: employee.id,
          companyId: employee.companyId,
          name: `${employee.person.lastName} ${employee.person.firstName}`,
          bankName: employee.bankName,
          bankCbu: employee.bankCbu,
          bankAlias: employee.bankAlias,
          hasAlimonyRetention: employee.hasAlimonyRetention,
          alimonyReference: employee.alimonyReference,
        },
        currentSalary: salaries.data.current,
        currentBalance: currentBalance.toFixed(2),
        from: range.from ?? null,
        to: range.to ?? null,
        openingBalance: statement.openingBalance.toFixed(2),
        totalDebit: statement.totalDebit.toFixed(2),
        totalCredit: statement.totalCredit.toFixed(2),
        closingBalance: statement.closingBalance.toFixed(2),
        entries: statement.rows.map(({ entry, balance }) => ({
          ...entry,
          balance: balance.toFixed(2),
          reversed: entry.reversal != null,
        })),
      },
    };
  }

  async createEntry(
    employeeId: number,
    dto: CreateAccountEntryDto,
    userId: number,
  ) {
    const employee = await this.requireEmployee(employeeId);
    if (employee.companyId == null) {
      throw new BadRequestException(
        "El empleado no tiene empresa asignada; asignala antes de cargar movimientos",
      );
    }
    const date = parseDateOnly(dto.date);
    if (date > todayDateOnly()) {
      throw new BadRequestException("No se pueden cargar movimientos con fecha futura");
    }
    const { debit, credit } = resolveSides(dto.category, dto.amount);

    const needsMethod = CATEGORIES_WITH_PAYMENT_METHOD.has(dto.category);
    if (needsMethod && !dto.paymentMethod) {
      throw new BadRequestException(
        `${CATEGORY_LABELS[dto.category]} requiere el medio de pago`,
      );
    }
    if (!needsMethod && dto.paymentMethod) {
      throw new BadRequestException(
        `${CATEGORY_LABELS[dto.category]} no lleva medio de pago`,
      );
    }

    const hasYear = dto.periodYear != null;
    const hasMonth = dto.periodMonth != null;
    if (hasYear !== hasMonth) {
      throw new BadRequestException("El período requiere año y mes");
    }
    if (dto.category === EmployeeAccountCategory.HABERES && !hasYear) {
      throw new BadRequestException("Los haberes requieren el período liquidado");
    }

    const detail = dto.detail?.trim() || null;
    if (dto.category === EmployeeAccountCategory.AJUSTE && !detail) {
      throw new BadRequestException("El ajuste requiere un detalle con el motivo");
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockEmployee(tx, employeeId);
      if (dto.category === EmployeeAccountCategory.SALDO_INICIAL) {
        const existing = await tx.employeeAccountEntry.findFirst({
          where: {
            employeeId,
            category: EmployeeAccountCategory.SALDO_INICIAL,
            reversalOfId: null,
            reversal: { is: null },
          },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            "El empleado ya tiene un saldo inicial; reversalo antes de cargar otro",
          );
        }
      }
      const entry = await tx.employeeAccountEntry.create({
        data: {
          employeeId,
          companyId: employee.companyId!,
          date,
          category: dto.category,
          paymentMethod: dto.paymentMethod ?? null,
          detail,
          debit,
          credit,
          periodYear: dto.periodYear ?? null,
          periodMonth: dto.periodMonth ?? null,
          notes: dto.notes?.trim() || null,
          createdById: userId,
        },
        include: ENTRY_INCLUDE,
      });
      return { data: entry };
    });
  }

  async reverseEntry(
    employeeId: number,
    entryId: number,
    dto: ReverseAccountEntryDto,
    userId: number,
  ) {
    await this.requireEmployee(employeeId);
    return this.prisma.$transaction(async (tx) => {
      await this.lockEmployee(tx, employeeId);
      const original = await tx.employeeAccountEntry.findFirst({
        where: { id: entryId, employeeId },
        include: { reversal: { select: { id: true } } },
      });
      if (!original) throw new NotFoundException("Movimiento no encontrado");
      if (original.reversalOfId != null) {
        throw new ConflictException("No se puede reversar una reversa");
      }
      if (original.reversal) {
        throw new ConflictException("El movimiento ya fue reversado");
      }
      if (original.paymentOrderId != null) {
        throw new ConflictException(
          "El movimiento es un pago en efectivo de Tesorería; para corregirlo, registrá la devolución de la orden en Tesorería",
        );
      }
      if (original.payrollLineId != null) {
        throw new ConflictException(
          "El movimiento es de una liquidación de sueldos; para corregirlo, anulá la liquidación desde Sueldos",
        );
      }

      const label = original.detail ?? CATEGORY_LABELS[original.category];
      const reversal = await tx.employeeAccountEntry.create({
        data: {
          employeeId,
          companyId: original.companyId,
          date: todayDateOnly(),
          category: original.category,
          paymentMethod: original.paymentMethod,
          detail: `Reversa: ${label}`.slice(0, 191),
          debit: original.credit,
          credit: original.debit,
          periodYear: original.periodYear,
          periodMonth: original.periodMonth,
          notes: dto.reason.trim(),
          reversalOfId: original.id,
          createdById: userId,
        },
        include: ENTRY_INCLUDE,
      });
      return { data: reversal };
    });
  }

  async exportAccount(
    employeeId: number,
    range: AccountRangeQueryDto,
    userId: number,
  ) {
    const employee = await this.requireEmployee(employeeId);
    const [statement, user] = await Promise.all([
      this.buildStatement(employeeId, range),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, username: true },
      }),
    ]);
    const name = `${employee.person.lastName} ${employee.person.firstName}`;
    const buffer = await this.excel.build({
      employeeName: name,
      employeeCode: employee.employeeCode,
      cuil: employee.person.cuil ?? employee.person.dni ?? null,
      companyName: employee.company?.businessName ?? employee.company?.name ?? "",
      from: range.from ? parseDateOnly(range.from) : null,
      to: range.to ? parseDateOnly(range.to) : null,
      openingBalance: statement.openingBalance.toNumber(),
      totalDebit: statement.totalDebit.toNumber(),
      totalCredit: statement.totalCredit.toNumber(),
      closingBalance: statement.closingBalance.toNumber(),
      generatedBy: user?.name ?? user?.username ?? "Usuario",
      rows: statement.rows.map(({ entry, balance }) => ({
        date: entry.date,
        category: CATEGORY_LABELS[entry.category],
        paymentMethod: entry.paymentMethod
          ? PAYMENT_METHOD_LABELS[entry.paymentMethod]
          : null,
        detail: entry.detail,
        period:
          entry.periodYear != null && entry.periodMonth != null
            ? `${entry.periodYear}-${String(entry.periodMonth).padStart(2, "0")}`
            : null,
        debit: entry.debit.toNumber(),
        credit: entry.credit.toNumber(),
        balance: balance.toNumber(),
        createdBy: entry.createdBy?.name ?? entry.createdBy?.username ?? null,
        status: entry.reversal
          ? "Reversado"
          : entry.reversalOfId != null
            ? "Reversa"
            : null,
        notes: entry.notes,
      })),
    });
    const slug = name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    const period = [range.from, range.to].filter(Boolean).join("_a_") || "completa";
    return {
      buffer,
      fileName: `cuenta-corriente-${slug || employeeId}-${period}.xlsx`,
    };
  }

  /** Cuenta sueldo y retención alimentaria, que usa la liquidación del mes. */
  async updatePaymentInfo(employeeId: number, dto: UpdatePaymentInfoDto) {
    await this.requireEmployee(employeeId);
    const clean = (value: string | undefined) =>
      value === undefined ? undefined : value.trim() || null;
    const employee = await this.prisma.employee.update({
      where: { id: employeeId },
      data: {
        bankName: clean(dto.bankName),
        bankCbu: clean(dto.bankCbu),
        bankAlias: clean(dto.bankAlias),
        hasAlimonyRetention: dto.hasAlimonyRetention,
        alimonyReference: clean(dto.alimonyReference),
      },
      select: {
        id: true,
        bankName: true,
        bankCbu: true,
        bankAlias: true,
        hasAlimonyRetention: true,
        alimonyReference: true,
      },
    });
    return { data: employee };
  }

  // ── Auxiliares ───────────────────────────────────────────────────────

  private async buildStatement(employeeId: number, range: AccountRangeQueryDto) {
    const from = range.from ? parseDateOnly(range.from) : null;
    const to = range.to ? parseDateOnly(range.to) : null;
    if (from && to && from > to) {
      throw new BadRequestException(
        "La fecha desde no puede ser posterior a la fecha hasta",
      );
    }
    const toExclusive = to ? new Date(to.getTime() + DAY_MS) : null;

    const [before, entries] = await Promise.all([
      from
        ? this.prisma.employeeAccountEntry.aggregate({
            where: { employeeId, date: { lt: from } },
            _sum: { debit: true, credit: true },
          })
        : Promise.resolve(null),
      this.prisma.employeeAccountEntry.findMany({
        where: {
          employeeId,
          date: {
            ...(from ? { gte: from } : {}),
            ...(toExclusive ? { lt: toExclusive } : {}),
          },
        },
        include: ENTRY_INCLUDE,
        orderBy: [{ date: "asc" }, { id: "asc" }],
      }),
    ]);
    const openingBalance = new Prisma.Decimal(before?._sum.credit ?? 0).minus(
      before?._sum.debit ?? 0,
    );
    return { openingBalance, ...runningBalances(openingBalance, entries) };
  }

  private async requireEmployee(employeeId: number) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      include: {
        person: {
          select: { firstName: true, lastName: true, cuil: true, dni: true },
        },
        company: { select: { name: true, businessName: true } },
      },
    });
    if (!employee) throw new NotFoundException("Empleado no encontrado");
    return employee;
  }

  /** Serializa las operaciones sobre la cuenta de un mismo empleado. */
  private lockEmployee(tx: Prisma.TransactionClient, employeeId: number) {
    return lockEmployees(tx, [employeeId]);
  }

  private money(value: Prisma.Decimal) {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(value.toNumber());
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
