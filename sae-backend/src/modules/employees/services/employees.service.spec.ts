import {
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { EmployeeStatus, EmployeeTerminationReason } from "../../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { HistoryLogService } from "@modules/history/services/history-log.service";
import { EmployeesService } from "./employees.service";

describe("EmployeesService termination", () => {
  const today = new Date();
  const effectiveDate = `${today.getUTCFullYear()}-${String(
    today.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;

  let prisma: {
    employee: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let transaction: {
    employee: {
      updateMany: jest.Mock;
      findUniqueOrThrow: jest.Mock;
    };
    employeeTermination: { create: jest.Mock };
    historyLog: { create: jest.Mock };
  };
  let service: EmployeesService;

  beforeEach(() => {
    transaction = {
      employee: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 7 }),
      },
      employeeTermination: {
        create: jest.fn().mockResolvedValue({
          id: 21,
          employeeId: 7,
          reason: EmployeeTerminationReason.RESIGNATION,
          effectiveDate: new Date(effectiveDate),
        }),
      },
      historyLog: {
        create: jest.fn().mockResolvedValue({ id: 32 }),
      },
    };
    prisma = {
      employee: {
        findFirst: jest.fn().mockResolvedValue({
          id: 7,
          status: EmployeeStatus.ACTIVE,
          hireDate: new Date("2020-01-01T00:00:00.000Z"),
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 7,
          status: EmployeeStatus.ACTIVE,
        }),
      },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      ),
    };
    service = new EmployeesService(
      prisma as unknown as PrismaService,
      {} as HistoryLogService
    );
  });

  it("updates the employee and records the termination and history atomically", async () => {
    const result = await service.terminate(
      7,
      {
        reason: EmployeeTerminationReason.RESIGNATION,
        effectiveDate,
        notes: "Renuncia presentada",
      },
      4
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.employee.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 7,
          deletedAt: null,
          status: { not: EmployeeStatus.TERMINATED },
        },
        data: {
          status: EmployeeStatus.TERMINATED,
          endDate: new Date(effectiveDate),
        },
      })
    );
    expect(transaction.employeeTermination.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 7,
          reason: EmployeeTerminationReason.RESIGNATION,
          recordedByUserId: 4,
        }),
      })
    );
    expect(transaction.historyLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "EMPLOYEE_TERMINATION",
          description: null,
          employeeId: 7,
          employeeTerminationId: 21,
        }),
      })
    );
    expect(result.data.employee).toEqual({ id: 7 });
    expect(result.data.termination.id).toBe(21);
  });

  it("rejects a second termination without opening a transaction", async () => {
    prisma.employee.findFirst.mockResolvedValue({
      id: 7,
      status: EmployeeStatus.TERMINATED,
      hireDate: new Date("2020-01-01T00:00:00.000Z"),
    });

    await expect(
      service.terminate(
        7,
        {
          reason: EmployeeTerminationReason.RETIREMENT,
          effectiveDate,
        },
        4
      )
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("requires an explanation for an OTHER termination reason", async () => {
    await expect(
      service.terminate(
        7,
        {
          reason: EmployeeTerminationReason.OTHER,
          effectiveDate,
          notes: "   ",
        },
        4
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("prevents creating or directly updating an employee to terminated", async () => {
    await expect(
      service.create({
        status: EmployeeStatus.TERMINATED,
        hireDate: effectiveDate,
        categoryId: 1,
        positionId: 1,
        personId: 1,
      })
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(7, { status: EmployeeStatus.TERMINATED })
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("prevents reactivating a terminated employee through profile editing", async () => {
    prisma.employee.findUnique.mockResolvedValue({
      id: 7,
      status: EmployeeStatus.TERMINATED,
      deletedAt: null,
    });

    await expect(
      service.update(7, { status: EmployeeStatus.ACTIVE })
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rejects termination dates before hire or in the future", async () => {
    await expect(
      service.terminate(
        7,
        {
          reason: EmployeeTerminationReason.DISMISSAL,
          effectiveDate: "2019-12-31",
        },
        4
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.terminate(
        7,
        {
          reason: EmployeeTerminationReason.DISMISSAL,
          effectiveDate: "2999-01-01",
        },
        4
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
