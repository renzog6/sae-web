import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  EmployeeAccountCategory,
  EmployeePaymentMethod,
  CashPaymentPurpose,
  EmployeeStatus,
  PaymentOrderStatus,
  PayrollRunStatus,
  Prisma,
  Role,
} from "../../../../generated/prisma/client";
import { TreasuryService } from "../../treasury/treasury.service";
import { CreateCashOrdersDto } from "./dto/create-cash-orders.dto";
import { PrismaService } from "@prisma/prisma.service";
import { lockEmployees } from "../employee-accounts/employee-account.lock";
import { parseDateOnly, todayDateOnly } from "../employee-accounts/employee-account.math";
import { AddPayrollLineDto } from "./dto/add-payroll-line.dto";
import { CreatePayrollRunDto } from "./dto/create-payroll-run.dto";
import { ListPayrollRunsQueryDto } from "./dto/list-payroll-runs-query.dto";
import { PayrollDateDto } from "./dto/payroll-date.dto";
import { ReversePayrollRunDto } from "./dto/reverse-payroll-run.dto";
import { UpdatePayrollLinesDto } from "./dto/update-payroll-lines.dto";
import {
  activeKey,
  payrollTotals,
  periodBounds,
  periodLabel,
  suggestedCash,
} from "./payroll.math";
import { PayrollReportService } from "./payroll-report.service";
import { assertOwnCompany } from "@common/utils/own-company";

const USER_SELECT = { select: { id: true, name: true, username: true } } as const;

const RUN_INCLUDE = {
  company: { select: { id: true, name: true, businessName: true, cuit: true } },
  createdBy: USER_SELECT,
  confirmedBy: USER_SELECT,
  depositsRegisteredBy: USER_SELECT,
  reversedBy: USER_SELECT,
} satisfies Prisma.PayrollRunInclude;

const LINE_INCLUDE = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      status: true,
      bankName: true,
      bankCbu: true,
      bankAlias: true,
      hasAlimonyRetention: true,
      alimonyReference: true,
      person: { select: { firstName: true, lastName: true, cuil: true, dni: true } },
    },
  },
  paymentOrders: {
    where: { status: { not: PaymentOrderStatus.CANCELLED } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      number: true,
      status: true,
      amount: true,
      issueDate: true,
      paymentDate: true,
      cashBox: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.PayrollRunLineInclude;

type LineWithEmployee = Prisma.PayrollRunLineGetPayload<{ include: typeof LINE_INCLUDE }>;

/**
 * Liquidación del mes, por empresa.
 *
 * Borrador → confirmar (acredita los haberes) → registrar depósitos (debita
 * caja de ahorro y cuenta judicial) → generar pagos en efectivo (órdenes de
 * Tesorería; el débito en la cuenta lo registra Tesorería al pagarlas).
 * Anular reversa todos los movimientos que generó.
 */
@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: PayrollReportService,
    private readonly treasury: TreasuryService,
  ) {}

  /**
   * @param activeCompanyId Empresa activa (X-Company-Id); sólo filtra si el
   *   pedido no trae `companyId` explícito. null = "Todas".
   */
  async list(query: ListPayrollRunsQueryDto, activeCompanyId: number | null = null) {
    const companyId = query.companyId ?? activeCompanyId;
    const runs = await this.prisma.payrollRun.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        ...(query.periodYear ? { periodYear: query.periodYear } : {}),
      },
      include: {
        ...RUN_INCLUDE,
        lines: { select: { previousBalance: true, salary: true, netDeposit: true, judicialDeposit: true } },
      },
      orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { id: "desc" }],
      take: 200,
    });
    return {
      data: runs.map(({ lines, ...run }) => ({
        ...run,
        employeeCount: lines.length,
        totals: this.serializeTotals(payrollTotals(lines)),
      })),
    };
  }

  async findOne(id: number) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id },
      include: { ...RUN_INCLUDE, lines: { include: LINE_INCLUDE } },
    });
    if (!run) throw new NotFoundException("Liquidación no encontrada");

    // En borrador el saldo anterior es el saldo actual de cada cuenta.
    const live =
      run.status === PayrollRunStatus.DRAFT
        ? await this.balances(
            this.prisma,
            run.lines.map((l) => l.employeeId),
          )
        : null;

    const lines = run.lines
      .map((line) => this.serializeLine(line, live?.get(line.employeeId)))
      .sort((a, b) => a.employeeName.localeCompare(b.employeeName, "es"));

    const sum = (key: "cashPaid" | "cashPending") =>
      lines.reduce((t, l) => t.plus(l[key]), new Prisma.Decimal(0)).toFixed(2);
    return {
      data: {
        ...run,
        periodLabel: periodLabel(run.periodYear, run.periodMonth),
        lines,
        totals: {
          ...this.serializeTotals(payrollTotals(lines)),
          cashPaid: sum("cashPaid"),
          cashPending: sum("cashPending"),
        },
      },
    };
  }

  async create(dto: CreatePayrollRunDto, userId: number) {
    const company = await this.prisma.company.findFirst({
      where: { id: dto.companyId, deletedAt: null },
      select: { id: true },
    });
    if (!company) throw new NotFoundException("Empresa no encontrada");
    await assertOwnCompany(this.prisma, dto.companyId);

    const { first, last } = periodBounds(dto.periodYear, dto.periodMonth);
    if (first > todayDateOnly()) {
      throw new BadRequestException("No se puede liquidar un mes futuro");
    }

    const key = activeKey(dto.companyId, dto.periodYear, dto.periodMonth);
    const existing = await this.prisma.payrollRun.findUnique({
      where: { activeKey: key },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `Ya hay una liquidación de ${periodLabel(dto.periodYear, dto.periodMonth)} para esta empresa`,
      );
    }

    const employees = await this.prisma.employee.findMany({
      where: { companyId: dto.companyId, status: EmployeeStatus.ACTIVE, deletedAt: null },
      select: { id: true },
    });
    const salaries = await this.salariesAt(
      employees.map((e) => e.id),
      last,
    );

    const run = await this.prisma.payrollRun.create({
      data: {
        companyId: dto.companyId,
        periodYear: dto.periodYear,
        periodMonth: dto.periodMonth,
        activeKey: key,
        notes: dto.notes?.trim() || null,
        createdById: userId,
        lines: {
          create: employees.map((e) => ({
            employeeId: e.id,
            salary: salaries.get(e.id) ?? new Prisma.Decimal(0),
          })),
        },
      },
      select: { id: true },
    });
    return this.findOne(run.id);
  }

  async updateLines(id: number, dto: UpdatePayrollLinesDto) {
    await this.prisma.$transaction(async (tx) => {
      const run = await this.lockRun(tx, id);
      const editable =
        run.status === PayrollRunStatus.DRAFT ||
        (run.status === PayrollRunStatus.CONFIRMED && !run.depositsRegisteredAt);
      if (!editable) {
        throw new ConflictException(
          "La liquidación ya tiene los depósitos registrados o está anulada; no se puede modificar",
        );
      }
      const existing = new Map(
        (
          await tx.payrollRunLine.findMany({ where: { runId: id }, include: LINE_INCLUDE })
        ).map((l) => [l.id, l]),
      );
      for (const line of dto.lines) {
        const current = existing.get(line.id);
        if (!current) {
          throw new BadRequestException(`La fila ${line.id} no pertenece a esta liquidación`);
        }
        if (
          line.judicialDeposit != null &&
          new Prisma.Decimal(line.judicialDeposit).gt(0) &&
          !current.employee.hasAlimonyRetention
        ) {
          throw new BadRequestException(
            `${this.employeeName(current)} no tiene marcada la retención alimentaria en su ficha`,
          );
        }
        if (line.salary != null && run.status !== PayrollRunStatus.DRAFT) {
          throw new ConflictException(
            "Los haberes ya se acreditaron; para cambiarlos anulá la liquidación",
          );
        }
        await tx.payrollRunLine.update({
          where: { id: line.id },
          data: {
            ...(line.salary != null ? { salary: new Prisma.Decimal(line.salary) } : {}),
            ...(line.netDeposit != null ? { netDeposit: new Prisma.Decimal(line.netDeposit) } : {}),
            ...(line.judicialDeposit != null
              ? { judicialDeposit: new Prisma.Decimal(line.judicialDeposit) }
              : {}),
          },
        });
      }
    });
    return this.findOne(id);
  }

  async addLine(id: number, dto: AddPayrollLineDto) {
    await this.prisma.$transaction(async (tx) => {
      const run = await this.lockRun(tx, id);
      this.requireDraft(run.status);
      const employee = await tx.employee.findFirst({
        where: { id: dto.employeeId, deletedAt: null },
        select: { id: true, companyId: true },
      });
      if (!employee) throw new NotFoundException("Empleado no encontrado");
      if (employee.companyId !== run.companyId) {
        throw new BadRequestException("El empleado no pertenece a la empresa de la liquidación");
      }
      const duplicate = await tx.payrollRunLine.findUnique({
        where: { runId_employeeId: { runId: id, employeeId: employee.id } },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException("El empleado ya está en la liquidación");
      const { last } = periodBounds(run.periodYear, run.periodMonth);
      const salaries = await this.salariesAt([employee.id], last, tx);
      await tx.payrollRunLine.create({
        data: {
          runId: id,
          employeeId: employee.id,
          salary: salaries.get(employee.id) ?? new Prisma.Decimal(0),
        },
      });
    });
    return this.findOne(id);
  }

  async removeLine(id: number, lineId: number) {
    await this.prisma.$transaction(async (tx) => {
      const run = await this.lockRun(tx, id);
      this.requireDraft(run.status);
      const deleted = await tx.payrollRunLine.deleteMany({ where: { id: lineId, runId: id } });
      if (deleted.count === 0) throw new NotFoundException("Fila no encontrada");
    });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.prisma.$transaction(async (tx) => {
      const run = await this.lockRun(tx, id);
      if (run.status !== PayrollRunStatus.DRAFT) {
        throw new ConflictException(
          "Sólo se elimina un borrador; una liquidación confirmada se anula",
        );
      }
      await tx.payrollRun.delete({ where: { id } });
    });
    return { data: { id } };
  }

  /** Acredita los haberes de cada fila en la cuenta corriente del empleado. */
  async confirm(id: number, dto: PayrollDateDto, userId: number) {
    const date = this.movementDate(dto.date);
    await this.prisma.$transaction(
      async (tx) => {
        const run = await this.lockRun(tx, id);
        this.requireDraft(run.status);
        const lines = await tx.payrollRunLine.findMany({
          where: { runId: id },
          include: LINE_INCLUDE,
        });
        if (lines.length === 0) {
          throw new BadRequestException("La liquidación no tiene empleados");
        }
        const withoutSalary = lines.filter((l) => !l.salary.gt(0));
        if (withoutSalary.length > 0) {
          throw new BadRequestException(
            `Faltan los haberes de: ${withoutSalary
              .map((l) => this.employeeName(l))
              .join(", ")}. Cargalos o quitalos de la liquidación`,
          );
        }

        const employeeIds = lines.map((l) => l.employeeId);
        await lockEmployees(tx, employeeIds);
        const balances = await this.balances(tx, employeeIds);
        const label = periodLabel(run.periodYear, run.periodMonth);

        for (const line of lines) {
          await tx.payrollRunLine.update({
            where: { id: line.id },
            data: { previousBalance: balances.get(line.employeeId) ?? new Prisma.Decimal(0) },
          });
        }
        await tx.employeeAccountEntry.createMany({
          data: lines.map((line) => ({
            employeeId: line.employeeId,
            companyId: run.companyId,
            date,
            category: EmployeeAccountCategory.HABERES,
            detail: `Sueldo ${label}`,
            credit: line.salary,
            periodYear: run.periodYear,
            periodMonth: run.periodMonth,
            payrollLineId: line.id,
            createdById: userId,
          })),
        });
        await tx.payrollRun.update({
          where: { id },
          data: {
            status: PayrollRunStatus.CONFIRMED,
            salaryDate: date,
            confirmedById: userId,
            confirmedAt: new Date(),
          },
        });
      },
      { timeout: 30_000 },
    );
    return this.findOne(id);
  }

  /** Debita en cada cuenta el depósito en caja de ahorro y el judicial. */
  async registerDeposits(id: number, dto: PayrollDateDto, userId: number) {
    const date = this.movementDate(dto.date);
    await this.prisma.$transaction(
      async (tx) => {
        const run = await this.lockRun(tx, id);
        if (run.status !== PayrollRunStatus.CONFIRMED) {
          throw new ConflictException("Primero hay que confirmar la liquidación");
        }
        if (run.depositsRegisteredAt) {
          throw new ConflictException("Los depósitos de esta liquidación ya se registraron");
        }
        if (run.salaryDate && date < run.salaryDate) {
          throw new BadRequestException(
            "La fecha de los depósitos no puede ser anterior a la de los haberes",
          );
        }
        const lines = await tx.payrollRunLine.findMany({ where: { runId: id } });
        const label = periodLabel(run.periodYear, run.periodMonth);
        const entries: Prisma.EmployeeAccountEntryCreateManyInput[] = [];
        for (const line of lines) {
          const base = {
            employeeId: line.employeeId,
            companyId: run.companyId,
            date,
            category: EmployeeAccountCategory.PAGO,
            detail: `Liquidación ${label}`,
            periodYear: run.periodYear,
            periodMonth: run.periodMonth,
            payrollLineId: line.id,
            createdById: userId,
          };
          if (line.netDeposit.gt(0)) {
            entries.push({
              ...base,
              paymentMethod: EmployeePaymentMethod.DEPOSITO_CA,
              debit: line.netDeposit,
            });
          }
          if (line.judicialDeposit.gt(0)) {
            entries.push({
              ...base,
              paymentMethod: EmployeePaymentMethod.DEPOSITO_CJ,
              detail: `Retención alimentaria ${label}`,
              debit: line.judicialDeposit,
            });
          }
        }
        if (entries.length === 0) {
          throw new BadRequestException(
            "No hay importes para depositar: cargá el neto del recibo de cada empleado",
          );
        }
        await lockEmployees(
          tx,
          lines.map((l) => l.employeeId),
        );
        await tx.employeeAccountEntry.createMany({ data: entries });
        await tx.payrollRun.update({
          where: { id },
          data: {
            depositsDate: date,
            depositsRegisteredById: userId,
            depositsRegisteredAt: new Date(),
          },
        });
      },
      { timeout: 30_000 },
    );
    return this.findOne(id);
  }

  /** Anula una liquidación confirmada: reversa todos los movimientos que generó. */
  async reverse(id: number, dto: ReversePayrollRunDto, userId: number) {
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException("Indicá el motivo de la anulación");
    await this.prisma.$transaction(
      async (tx) => {
        const run = await this.lockRun(tx, id);
        if (run.status !== PayrollRunStatus.CONFIRMED) {
          throw new ConflictException(
            run.status === PayrollRunStatus.DRAFT
              ? "Un borrador no se anula: se elimina"
              : "La liquidación ya está anulada",
          );
        }
        const lines = await tx.payrollRunLine.findMany({
          where: { runId: id },
          select: { employeeId: true },
        });
        // Efectivo: lo pagado se devuelve primero en Tesorería; lo pendiente se anula.
        const orders = await tx.$queryRaw<{ id: number; status: PaymentOrderStatus }[]>`
          SELECT po.id, po.status FROM payment_orders po
          JOIN payroll_run_lines l ON l.id = po.payroll_line_id
          WHERE l.run_id = ${id} ORDER BY po.id FOR UPDATE
        `;
        const paid = orders.filter((o) => o.status === PaymentOrderStatus.PAID).length;
        if (paid > 0) {
          throw new ConflictException(
            `Hay ${paid} pago(s) en efectivo ya hechos. Registrá la devolución en Tesorería antes de anular`,
          );
        }
        const pending = orders.filter((o) => o.status === PaymentOrderStatus.PENDING);
        if (pending.length > 0) {
          await tx.paymentOrder.updateMany({
            where: { id: { in: pending.map((o) => o.id) }, status: PaymentOrderStatus.PENDING },
            data: {
              status: PaymentOrderStatus.CANCELLED,
              reversedById: userId,
              reversedAt: new Date(),
              reversalReason: `Anulación de la liquidación: ${reason}`.slice(0, 191),
            },
          });
        }
        await lockEmployees(
          tx,
          lines.map((l) => l.employeeId),
        );
        const originals = await tx.employeeAccountEntry.findMany({
          where: {
            payrollLine: { runId: id },
            reversalOfId: null,
            reversal: { is: null },
          },
        });
        const today = todayDateOnly();
        if (originals.length > 0) {
          await tx.employeeAccountEntry.createMany({
            data: originals.map((entry) => ({
              employeeId: entry.employeeId,
              companyId: entry.companyId,
              date: today,
              category: entry.category,
              paymentMethod: entry.paymentMethod,
              detail: `Reversa: ${entry.detail ?? ""}`.slice(0, 191),
              debit: entry.credit,
              credit: entry.debit,
              periodYear: entry.periodYear,
              periodMonth: entry.periodMonth,
              notes: `Anulación de la liquidación: ${reason}`,
              reversalOfId: entry.id,
              payrollLineId: entry.payrollLineId,
              createdById: userId,
            })),
          });
        }
        await tx.payrollRun.update({
          where: { id },
          data: {
            status: PayrollRunStatus.REVERSED,
            activeKey: null,
            reversedById: userId,
            reversedAt: new Date(),
            reverseReason: reason.slice(0, 191),
          },
        });
      },
      { timeout: 30_000 },
    );
    return this.findOne(id);
  }

  /**
   * Crea una orden de pago de Tesorería (finalidad «Sueldo») por cada fila
   * elegida. Al pagarla el cajero, Tesorería debita «Pago / Efectivo» en la
   * cuenta del empleado. Una fila con una orden pendiente o pagada no admite
   * otra: si el importe estaba mal, se anula la orden en Tesorería y se genera
   * de nuevo.
   */
  async createCashOrders(id: number, dto: CreateCashOrdersDto, userId: number) {
    const lineIds = dto.lines.map((l) => l.lineId);
    if (new Set(lineIds).size !== lineIds.length) {
      throw new BadRequestException("Hay filas repetidas");
    }
    let created = 0;
    await this.prisma.$transaction(
      async (tx) => {
        const run = await this.lockRun(tx, id);
        if (run.status !== PayrollRunStatus.CONFIRMED) {
          throw new ConflictException(
            run.status === PayrollRunStatus.DRAFT
              ? "Primero hay que confirmar la liquidación"
              : "La liquidación está anulada",
          );
        }
        const lines = new Map(
          (
            await tx.payrollRunLine.findMany({
              where: { runId: id, id: { in: lineIds } },
              include: LINE_INCLUDE,
            })
          ).map((l) => [l.id, l]),
        );
        const label = periodLabel(run.periodYear, run.periodMonth);
        const actor = { id: userId, companyId: run.companyId, role: Role.ADMIN };
        for (const item of dto.lines) {
          const line = lines.get(item.lineId);
          if (!line) {
            throw new BadRequestException(`La fila ${item.lineId} no pertenece a esta liquidación`);
          }
          if (!new Prisma.Decimal(item.amount).gt(0)) {
            throw new BadRequestException(`El efectivo de ${this.employeeName(line)} debe ser mayor a cero`);
          }
          if (line.paymentOrders.some((o) => o.status === PaymentOrderStatus.PENDING)) {
            throw new ConflictException(
              `${this.employeeName(line)} ya tiene una orden de efectivo pendiente de pago`,
            );
          }
          await this.treasury.issuePaymentOrder(
            tx,
            {
              cashBoxId: dto.cashBoxId,
              companyId: run.companyId,
              payeeEmployeeId: line.employeeId,
              amount: item.amount,
              purpose: CashPaymentPurpose.SALARY,
              concept: `Sueldo ${label} - efectivo`,
            },
            actor,
            { payrollLineId: line.id },
          );
          created += 1;
        }
      },
      { timeout: 30_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    const result = await this.findOne(id);
    return { ...result, created };
  }

  async depositsReport(id: number, format: "pdf" | "xlsx", userId: number) {
    const { data: run } = await this.findOne(id);
    if (run.status === PayrollRunStatus.REVERSED) {
      throw new ConflictException("La liquidación está anulada");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, username: true },
    });
    const rows = run.lines
      .filter((l) => Number(l.netDeposit) > 0 || Number(l.judicialDeposit) > 0)
      .map((l) => ({
        employeeCode: l.employeeCode,
        employeeName: l.employeeName,
        cuil: l.cuil,
        bankName: l.bankName,
        bankCbu: l.bankCbu,
        bankAlias: l.bankAlias,
        netDeposit: Number(l.netDeposit),
        judicialDeposit: Number(l.judicialDeposit),
      }));
    if (rows.length === 0) {
      throw new BadRequestException("No hay depósitos cargados en esta liquidación");
    }
    const input = {
      companyName: run.company.businessName ?? run.company.name,
      companyCuit: run.company.cuit,
      period: run.periodLabel,
      depositsDate: run.depositsDate,
      status: run.status,
      generatedBy: user?.name ?? user?.username ?? "Usuario",
      rows,
      totalNet: Number(run.totals.netDeposit),
      totalJudicial: Number(run.totals.judicialDeposit),
    };
    const base = `depositos-${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}-${this.slug(run.company.name)}`;
    return format === "xlsx"
      ? {
          buffer: await this.reports.depositsExcel(input),
          fileName: `${base}.xlsx`,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }
      : {
          buffer: await this.reports.depositsPdf(input),
          fileName: `${base}.pdf`,
          contentType: "application/pdf",
        };
  }

  /** Excel de las retenciones alimentarias del mes, para el juzgado o el estudio. */
  async alimonyReport(id: number, userId: number) {
    const { data: run } = await this.findOne(id);
    if (run.status === PayrollRunStatus.REVERSED) {
      throw new ConflictException("La liquidación está anulada");
    }
    const rows = run.lines
      .filter((l) => l.hasAlimonyRetention || Number(l.judicialDeposit) > 0)
      .map((l) => ({
        employeeCode: l.employeeCode,
        employeeName: l.employeeName,
        cuil: l.cuil,
        reference: l.alimonyReference,
        amount: Number(l.judicialDeposit),
      }));
    if (rows.length === 0) {
      throw new BadRequestException(
        "Ningún empleado de la liquidación tiene retención alimentaria",
      );
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, username: true },
    });
    const buffer = await this.reports.alimonyExcel({
      companyName: run.company.businessName ?? run.company.name,
      companyCuit: run.company.cuit,
      period: run.periodLabel,
      depositsDate: run.depositsDate,
      generatedBy: user?.name ?? user?.username ?? "Usuario",
      rows,
      total: Number(run.totals.judicialDeposit),
    });
    return {
      buffer,
      fileName: `retenciones-alimentarias-${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}-${this.slug(run.company.name)}.xlsx`,
    };
  }

  // ── Auxiliares ───────────────────────────────────────────────────────

  private async lockRun(tx: Prisma.TransactionClient, id: number) {
    const rows = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM payroll_runs WHERE id = ${id} FOR UPDATE
    `;
    if (rows.length === 0) throw new NotFoundException("Liquidación no encontrada");
    return tx.payrollRun.findUniqueOrThrow({ where: { id } });
  }

  private requireDraft(status: PayrollRunStatus) {
    if (status !== PayrollRunStatus.DRAFT) {
      throw new ConflictException("La liquidación ya fue confirmada; no se puede modificar");
    }
  }

  private movementDate(value: string) {
    const date = parseDateOnly(value);
    if (date > todayDateOnly()) {
      throw new BadRequestException("La fecha no puede ser futura");
    }
    return date;
  }

  /** Saldo actual de cada cuenta (haber − debe). */
  private async balances(
    client: Prisma.TransactionClient | PrismaService,
    employeeIds: number[],
  ) {
    const result = new Map<number, Prisma.Decimal>();
    if (employeeIds.length === 0) return result;
    const sums = await client.employeeAccountEntry.groupBy({
      by: ["employeeId"],
      where: { employeeId: { in: employeeIds } },
      _sum: { debit: true, credit: true },
    });
    for (const row of sums) {
      result.set(
        row.employeeId,
        new Prisma.Decimal(row._sum.credit ?? 0).minus(row._sum.debit ?? 0),
      );
    }
    return result;
  }

  /** Sueldo acordado vigente al último día del período. */
  private async salariesAt(
    employeeIds: number[],
    date: Date,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const result = new Map<number, Prisma.Decimal>();
    if (employeeIds.length === 0) return result;
    const salaries = await client.employeeSalary.findMany({
      where: { employeeId: { in: employeeIds }, effectiveFrom: { lte: date } },
      orderBy: { effectiveFrom: "desc" },
      select: { employeeId: true, amount: true },
    });
    for (const salary of salaries) {
      if (!result.has(salary.employeeId)) result.set(salary.employeeId, salary.amount);
    }
    return result;
  }

  private serializeLine(line: LineWithEmployee, liveBalance?: Prisma.Decimal) {
    const previousBalance = liveBalance ?? line.previousBalance;
    const { employee } = line;
    const cashSum = (status: PaymentOrderStatus) =>
      line.paymentOrders
        .filter((o) => o.status === status)
        .reduce((t, o) => t.plus(o.amount), new Prisma.Decimal(0));
    const suggested = suggestedCash(
      previousBalance,
      line.salary,
      line.netDeposit,
      line.judicialDeposit,
    );
    const cashPaid = cashSum(PaymentOrderStatus.PAID);
    const cashPending = cashSum(PaymentOrderStatus.PENDING);
    const remaining = suggested.minus(cashPaid).minus(cashPending);
    return {
      id: line.id,
      employeeId: line.employeeId,
      employeeName: this.employeeName(line),
      employeeCode: employee.employeeCode,
      employeeStatus: employee.status,
      cuil: employee.person.cuil ?? employee.person.dni ?? null,
      bankName: employee.bankName,
      bankCbu: employee.bankCbu,
      bankAlias: employee.bankAlias,
      missingBankAccount: !employee.bankCbu && !employee.bankAlias,
      hasAlimonyRetention: employee.hasAlimonyRetention,
      alimonyReference: employee.alimonyReference,
      previousBalance: new Prisma.Decimal(previousBalance).toFixed(2),
      salary: line.salary.toFixed(2),
      netDeposit: line.netDeposit.toFixed(2),
      judicialDeposit: line.judicialDeposit.toFixed(2),
      suggestedCash: suggested.toFixed(2),
      cashPaid: cashPaid.toFixed(2),
      cashPending: cashPending.toFixed(2),
      /** Efectivo que falta ordenar: sugerido − pagado − pendiente (mín. 0). */
      cashRemaining: (remaining.gt(0) ? remaining : new Prisma.Decimal(0)).toFixed(2),
      cashOrders: line.paymentOrders.map((o) => ({
        id: o.id,
        number: o.number,
        status: o.status,
        amount: o.amount.toFixed(2),
        issueDate: o.issueDate,
        paymentDate: o.paymentDate,
        cashBox: o.cashBox,
      })),
    };
  }

  private serializeTotals(totals: ReturnType<typeof payrollTotals>) {
    return {
      previousBalance: totals.previousBalance.toFixed(2),
      salary: totals.salary.toFixed(2),
      netDeposit: totals.netDeposit.toFixed(2),
      judicialDeposit: totals.judicialDeposit.toFixed(2),
      suggestedCash: totals.suggestedCash.toFixed(2),
    };
  }

  private employeeName(line: LineWithEmployee) {
    return `${line.employee.person.lastName} ${line.employee.person.firstName}`;
  }

  private slug(value: string) {
    return (
      value
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "empresa"
    );
  }
}
