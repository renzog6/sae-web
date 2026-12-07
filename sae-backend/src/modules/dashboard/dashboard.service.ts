import { Injectable } from "@nestjs/common";
import {
  CashRenditionStatus,
  EmployeeStatus,
  EquipmentStatus,
  PaymentOrderStatus,
  PayrollRunStatus,
  Prisma,
  TireStatus,
} from "../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { todayDateOnly } from "../employees/employee-accounts/employee-account.math";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Resumen del tablero de inicio: conteos reales en una sola consulta del
 * frontend. Los datos de sueldos y de tesorería pendientes sólo van a ADMIN.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(role: string | undefined) {
    const today = todayDateOnly();
    const tomorrow = new Date(today.getTime() + DAY_MS);
    const isAdmin = role === "ADMIN";

    const [employeesByStatus, onVacation, companies, equipmentByStatus, tiresByStatus] =
      await Promise.all([
        this.prisma.employee.groupBy({
          by: ["status"],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.employeeVacation.count({
          where: {
            type: "TAKEN",
            startDate: { lt: tomorrow },
            endDate: { gte: today },
            employee: { deletedAt: null, status: EmployeeStatus.ACTIVE },
          },
        }),
        this.prisma.company.count({ where: { deletedAt: null } }),
        this.prisma.equipment.groupBy({
          by: ["status"],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.tire.groupBy({
          by: ["status"],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
      ]);

    const count = <T extends string>(
      rows: Array<{ status: T; _count: { _all: number } }>,
      status: T,
    ) => rows.find((r) => r.status === status)?._count._all ?? 0;

    return {
      data: {
        employees: {
          active: count(employeesByStatus, EmployeeStatus.ACTIVE),
          suspended: count(employeesByStatus, EmployeeStatus.SUSPENDED),
          onVacationToday: onVacation,
        },
        companies: { total: companies },
        equipment: {
          active: count(equipmentByStatus, EquipmentStatus.ACTIVE),
          maintenance: count(equipmentByStatus, EquipmentStatus.MAINTENANCE),
          inactive: count(equipmentByStatus, EquipmentStatus.INACTIVE),
        },
        tires: {
          inUse: count(tiresByStatus, TireStatus.IN_USE),
          inStock: count(tiresByStatus, TireStatus.IN_STOCK),
          underRepair: count(tiresByStatus, TireStatus.UNDER_REPAIR),
          recap: count(tiresByStatus, TireStatus.RECAP),
        },
        admin: isAdmin ? await this.adminSummary(today) : null,
      },
    };
  }

  private async adminSummary(today: Date) {
    // Período a liquidar: el mes anterior al actual
    const year = today.getUTCMonth() === 0 ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
    const month = today.getUTCMonth() === 0 ? 12 : today.getUTCMonth();

    const [pendingOrders, submittedRenditions, runs, balances] = await Promise.all([
      this.prisma.paymentOrder.aggregate({
        where: { status: PaymentOrderStatus.PENDING },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.cashRendition.count({ where: { status: CashRenditionStatus.SUBMITTED } }),
      this.prisma.payrollRun.findMany({
        where: {
          periodYear: year,
          periodMonth: month,
          status: { not: PayrollRunStatus.REVERSED },
        },
        select: {
          id: true,
          status: true,
          depositsRegisteredAt: true,
          company: { select: { id: true, name: true, businessName: true } },
        },
      }),
      this.prisma.employeeAccountEntry.groupBy({
        by: ["employeeId"],
        _sum: { debit: true, credit: true },
      }),
    ]);

    let owedToEmployees = new Prisma.Decimal(0);
    let owedByEmployees = new Prisma.Decimal(0);
    let employeesWithBalance = 0;
    for (const row of balances) {
      const balance = new Prisma.Decimal(row._sum.credit ?? 0).minus(row._sum.debit ?? 0);
      if (balance.isZero()) continue;
      employeesWithBalance += 1;
      if (balance.isPositive()) owedToEmployees = owedToEmployees.plus(balance);
      else owedByEmployees = owedByEmployees.plus(balance.abs());
    }

    return {
      treasury: {
        pendingPaymentOrders: pendingOrders._count._all,
        pendingPaymentOrdersAmount: (pendingOrders._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
        submittedRenditions,
      },
      payroll: {
        periodYear: year,
        periodMonth: month,
        runs: runs.map((r) => ({
          id: r.id,
          status: r.status,
          depositsRegistered: r.depositsRegisteredAt != null,
          companyId: r.company.id,
          companyName: r.company.businessName ?? r.company.name,
        })),
        employeesWithBalance,
        owedToEmployees: owedToEmployees.toFixed(2),
        owedByEmployees: owedByEmployees.toFixed(2),
      },
    };
  }
}
