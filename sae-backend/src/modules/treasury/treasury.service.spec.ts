import { ConflictException, NotFoundException } from "@nestjs/common";
import {
  CashMovementType,
  CashRenditionStatus,
  PaymentOrderStatus,
  Prisma,
} from "../../../generated/prisma/client";
import { PrismaService } from "@prisma/prisma.service";
import { TreasuryService } from "./treasury.service";
import { CashReceiptPdfService } from "./cash-receipt-pdf.service";
import { CashMovementsExcelService } from "./cash-movements-excel.service";

describe("TreasuryService", () => {
  const actor = { id: 7, companyId: 2, role: "ADMIN" };
  let prisma: any;
  let tx: any;
  let service: TreasuryService;
  let receiptPdf: CashReceiptPdfService;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 1 }]),
      cashBox: {
        findFirst: jest.fn(async ({ where }: { where: { id: number } }) => ({
          id: where.id,
          companyId: 2,
          status: "OPEN",
          isActive: true,
          deletedAt: null,
          initialBalance: new Prisma.Decimal(0),
        })),
      },
      cashMovement: {
        groupBy: jest.fn().mockResolvedValue([
          {
            type: CashMovementType.TRANSFER_IN,
            _sum: { amount: new Prisma.Decimal(50) },
          },
        ]),
        create: jest.fn().mockResolvedValue({ id: 101 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 101,
          receiptNumber: "REC-2026-00000101",
          movementDate: new Date("2026-12-02T12:00:00.000Z"),
          type: CashMovementType.EXPENSE,
          amount: new Prisma.Decimal(20),
          description: "Test movement",
          counterpartyName: "Proveedor",
          cashBox: {
            name: "Caja principal",
            company: { name: "RCM SA", businessName: null, cuit: "30-12345678-9" },
          },
          createdBy: { name: "Admin", username: "admin" },
          approvedBy: { name: "Admin", username: "admin" },
          paymentOrder: null,
          renditionItem: null,
          renditionReturn: null,
          reversalOf: null,
        }),
        update: jest.fn().mockResolvedValue({
          id: 101,
          receiptNumber: "REC-2026-00000101",
        }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      cashReceipt: {
        create: jest.fn().mockResolvedValue({ id: 101 }),
      },
      cashTransfer: {
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 99 }),
      },
      cashRendition: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      paymentOrder: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
    };
    prisma = {
      cashMovement: {
        findUnique: jest.fn(),
      },
      paymentOrder: {
        findUnique: jest.fn(),
      },
      cashBox: {
        findFirst: jest.fn().mockResolvedValue({
          id: 1,
          companyId: 2,
          responsibleUserId: 9,
          status: "OPEN",
          isActive: true,
          deletedAt: null,
          initialBalance: new Prisma.Decimal(0),
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    receiptPdf = new CashReceiptPdfService();
    jest
      .spyOn(receiptPdf, "generate")
      .mockResolvedValue(Buffer.from("%PDF-test"));
    service = new TreasuryService(
      prisma as PrismaService,
      receiptPdf,
      new CashMovementsExcelService(),
    );
  });

  it("reverses a transfer as an atomic pair of opposite movements", async () => {
    tx.cashTransfer.findUnique.mockResolvedValue({
      id: 12,
      number: "TR-ORIGINAL",
      sourceCashBoxId: 1,
      destinationCashBoxId: 2,
      amount: new Prisma.Decimal(20),
      reversalOfId: null,
      reversals: [],
    });

    await expect(
      service.reverseTransfer(12, { reason: "Error de carga" }, actor),
    ).resolves.toEqual({ data: { id: 99 } });

    expect(tx.cashTransfer.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sourceCashBoxId: 2,
        destinationCashBoxId: 1,
        amount: new Prisma.Decimal(20),
        reversalOfId: 12,
        createdById: actor.id,
      }),
    });
    expect(tx.cashMovement.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          cashBoxId: 2,
          type: CashMovementType.TRANSFER_OUT,
          cashTransferId: 99,
        }),
        expect.objectContaining({
          cashBoxId: 1,
          type: CashMovementType.TRANSFER_IN,
          cashTransferId: 99,
        }),
      ]),
    });
  });

  it("does not allow reversing a transfer reversal", async () => {
    tx.cashTransfer.findUnique.mockResolvedValue({
      id: 12,
      number: "TR-REVERSAL",
      reversalOfId: 5,
      reversals: [],
    });

    await expect(
      service.reverseTransfer(12, { reason: "Error de carga" }, actor),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.cashTransfer.create).not.toHaveBeenCalled();
    expect(tx.cashMovement.createMany).not.toHaveBeenCalled();
  });

  it("records the actor and reason when rejecting a submitted rendition", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      status: CashRenditionStatus.SUBMITTED,
      submittedById: 8,
    });
    tx.cashRendition.update.mockResolvedValue({
      id: 22,
      status: CashRenditionStatus.REJECTED,
    });

    await service.rejectRendition(
      22,
      { reason: "Falta el comprobante" },
      actor,
    );

    expect(tx.cashRendition.update).toHaveBeenCalledWith({
      where: { id: 22 },
      data: {
        status: CashRenditionStatus.REJECTED,
        rejectionReason: "Falta el comprobante",
        rejectedById: actor.id,
      },
    });
  });

  it("reverses a paid order only by recording a linked refund income", async () => {
    prisma.paymentOrder.findUnique.mockResolvedValue({ cashBoxId: 1 });
    tx.paymentOrder.findUnique.mockResolvedValue({
      id: 35,
      number: "OP-35",
      status: PaymentOrderStatus.PAID,
      cashBoxId: 1,
      movement: {
        id: 75,
        amount: new Prisma.Decimal(42),
        reversals: [],
      },
    });
    tx.paymentOrder.update.mockResolvedValue({
      id: 35,
      status: PaymentOrderStatus.REVERSED,
    });

    await service.reversePaymentOrder(
      35,
      { reason: "Reembolso recibido" },
      actor,
    );

    expect(tx.cashMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cashBoxId: 1,
        type: CashMovementType.INCOME,
        amount: new Prisma.Decimal(42),
        reversalOfId: 75,
        createdById: actor.id,
      }),
    });
    expect(tx.paymentOrder.update).toHaveBeenCalledWith({
      where: { id: 35 },
      data: expect.objectContaining({
        status: PaymentOrderStatus.REVERSED,
        reversedById: actor.id,
        reversalReason: "Reembolso recibido",
      }),
    });
  });

  it("does not allow a user to reverse a payment", async () => {
    await expect(
      service.reversePaymentOrder(
        35,
        { reason: "Reembolso recibido" },
        { id: 8, companyId: 2, role: "USER" },
      ),
    ).rejects.toThrow("Sólo ADMIN puede reversar pagos");

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does not reverse an advance that already has renditions", async () => {
    prisma.paymentOrder.findUnique.mockResolvedValue({ cashBoxId: 1 });
    tx.paymentOrder.findUnique.mockResolvedValue({
      id: 35,
      status: PaymentOrderStatus.PAID,
      purpose: "EMPLOYEE_ADVANCE",
      cashBoxId: 1,
      movement: {
        id: 75,
        amount: new Prisma.Decimal(42),
        reversals: [],
      },
    });
    tx.cashRendition.count.mockResolvedValue(1);

    await expect(
      service.reversePaymentOrder(
        35,
        { reason: "Reembolso recibido" },
        actor,
      ),
    ).rejects.toThrow(
      "No se puede reversar un adelanto que ya tiene rendiciones asociadas",
    );
    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });

  it("records one approved rendition return as income to its original box", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      number: "REN-22",
      status: CashRenditionStatus.APPROVED,
      cashBoxId: 1,
      employeeId: 14,
      advancePaymentOrderId: 35,
      cashBox: {
        id: 1,
        companyId: 2,
        responsibleUserId: null,
        status: "OPEN",
        isActive: true,
        deletedAt: null,
        initialBalance: new Prisma.Decimal(0),
      },
    });
    tx.paymentOrder.findUnique
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        cashBoxId: 1,
        payeeEmployeeId: 14,
        purpose: "EMPLOYEE_ADVANCE",
        status: PaymentOrderStatus.PAID,
      })
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        renditions: [
          {
            status: CashRenditionStatus.APPROVED,
            totalAmount: new Prisma.Decimal(60),
            returnedAmount: new Prisma.Decimal(0),
          },
        ],
      });
    tx.cashRendition.update.mockResolvedValue({
      id: 22,
      returnedAmount: new Prisma.Decimal(12),
    });

    await service.returnRenditionBalance(
      22,
      { amount: "12.00" },
      actor,
    );

    expect(tx.cashMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cashBoxId: 1,
        type: CashMovementType.INCOME,
        amount: new Prisma.Decimal(12),
        renditionReturnId: 22,
        createdById: actor.id,
      }),
    });
    expect(tx.cashRendition.update).toHaveBeenCalledWith({
      where: { id: 22 },
      data: expect.objectContaining({
        returnedAmount: { increment: new Prisma.Decimal(12) },
        returnedById: actor.id,
      }),
    });
  });

  it("approves advance expenses without deducting the cash box twice", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      cashBoxId: 1,
      employeeId: 14,
      advancePaymentOrderId: 35,
      status: CashRenditionStatus.SUBMITTED,
      totalAmount: new Prisma.Decimal(60),
      submittedById: 8,
      items: [{ amount: new Prisma.Decimal(60) }],
    });
    tx.paymentOrder.findUnique
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        cashBoxId: 1,
        payeeEmployeeId: 14,
        purpose: "EMPLOYEE_ADVANCE",
        status: PaymentOrderStatus.PAID,
      })
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        renditions: [
          {
            status: CashRenditionStatus.SUBMITTED,
            totalAmount: new Prisma.Decimal(60),
            returnedAmount: new Prisma.Decimal(0),
          },
        ],
      });
    tx.cashRendition.update.mockResolvedValue({ id: 22 });

    await service.approveRendition(22, actor);

    expect(tx.cashMovement.create).not.toHaveBeenCalled();
    expect(tx.cashRendition.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: CashRenditionStatus.APPROVED,
          totalAmount: new Prisma.Decimal(60),
        }),
      }),
    );
  });

  it("prevents approved expenses and returns from exceeding the advance", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      cashBoxId: 1,
      employeeId: 14,
      advancePaymentOrderId: 35,
      status: CashRenditionStatus.SUBMITTED,
      totalAmount: new Prisma.Decimal(60),
      submittedById: 8,
      items: [{ amount: new Prisma.Decimal(60) }],
    });
    tx.paymentOrder.findUnique
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        cashBoxId: 1,
        payeeEmployeeId: 14,
        purpose: "EMPLOYEE_ADVANCE",
        status: PaymentOrderStatus.PAID,
      })
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        renditions: [
          {
            status: CashRenditionStatus.APPROVED,
            totalAmount: new Prisma.Decimal(40),
            returnedAmount: new Prisma.Decimal(10),
          },
          {
            status: CashRenditionStatus.SUBMITTED,
            totalAmount: new Prisma.Decimal(60),
            returnedAmount: new Prisma.Decimal(0),
          },
        ],
      });

    await expect(service.approveRendition(22, actor)).rejects.toThrow(
      "Los gastos y devoluciones comprometidos superan el importe del adelanto",
    );
    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });

  it("prevents a return from exceeding the remaining advance balance", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      number: "REN-22",
      status: CashRenditionStatus.APPROVED,
      cashBoxId: 1,
      employeeId: 14,
      advancePaymentOrderId: 35,
      cashBox: {
        id: 1,
        companyId: 2,
        responsibleUserId: null,
        status: "OPEN",
        isActive: true,
        deletedAt: null,
        initialBalance: new Prisma.Decimal(0),
      },
    });
    tx.paymentOrder.findUnique
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        cashBoxId: 1,
        payeeEmployeeId: 14,
        purpose: "EMPLOYEE_ADVANCE",
        status: PaymentOrderStatus.PAID,
      })
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        renditions: [
          {
            status: CashRenditionStatus.APPROVED,
            totalAmount: new Prisma.Decimal(80),
            returnedAmount: new Prisma.Decimal(0),
          },
        ],
      });

    await expect(
      service.returnRenditionBalance(22, { amount: "21.00" }, actor),
    ).rejects.toThrow(
      "La devolución supera el saldo disponible del adelanto (20.00)",
    );
    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });

  it("reserves submitted rendition amounts before accepting another", async () => {
    tx.cashRendition.findUnique.mockResolvedValue({
      id: 22,
      cashBoxId: 1,
      employeeId: 14,
      advancePaymentOrderId: 35,
      status: CashRenditionStatus.DRAFT,
      items: [{ amount: new Prisma.Decimal(60) }],
      cashBox: { companyId: 2, responsibleUserId: null },
    });
    tx.paymentOrder.findUnique
      .mockResolvedValueOnce({
        cashBoxId: 1,
        payeeEmployeeId: 14,
        purpose: "EMPLOYEE_ADVANCE",
        status: PaymentOrderStatus.PAID,
      })
      .mockResolvedValueOnce({
        amount: new Prisma.Decimal(100),
        renditions: [
          {
            status: CashRenditionStatus.SUBMITTED,
            totalAmount: new Prisma.Decimal(50),
            returnedAmount: new Prisma.Decimal(0),
          },
        ],
      });

    await expect(service.submitRendition(22, actor)).rejects.toThrow(
      "Los gastos superan el saldo disponible del adelanto (50.00)",
    );
    expect(tx.cashRendition.update).not.toHaveBeenCalled();
  });

  it("keeps a cash box open while submitted renditions need review", async () => {
    tx.cashRendition.count.mockResolvedValue(1);

    await expect(
      service.closeCashBox(1, { countedBalance: "50.00" }, actor),
    ).rejects.toThrow("No se puede cerrar una caja con rendiciones pendientes");
  });

  it("hides cash boxes that are not assigned to a user", async () => {
    await expect(
      service.findCashBoxMovements(1, 1, 50, {
        id: 8,
        companyId: 2,
        role: "USER",
      }),
    ).rejects.toThrow("Caja no encontrada");
  });

  it("does not allow a user to register balance adjustments", async () => {
    await expect(
      service.createMovement(
        1,
        {
          type: CashMovementType.ADJUSTMENT,
          amount: "5.00",
          description: "Corrección",
        },
        { id: 8, companyId: 2, role: "USER" },
      ),
    ).rejects.toThrow("Sólo ADMIN puede registrar ajustes");

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("requires a named counterparty for income and expense receipts", async () => {
    await expect(
      service.createMovement(
        1,
        { type: CashMovementType.INCOME, amount: "20.00" },
        actor,
      ),
    ).rejects.toThrow(
      "El comprobante requiere identificar quién entrega o recibe el dinero",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("creates and stores a PDF receipt for an income with its payer", async () => {
    tx.cashMovement.findUnique.mockResolvedValue({
      id: 101,
      receiptNumber: "REC-2026-00000101",
      movementDate: new Date("2026-12-02T12:00:00.000Z"),
      type: CashMovementType.INCOME,
      amount: new Prisma.Decimal(20),
      description: "Reintegro recibido",
      counterpartyName: "Proveedor",
      counterpartyDocument: "30-12345678-9",
      counterpartyAddress: "Villa Minetti",
      cashBox: {
        name: "Caja principal",
        company: { name: "RCM SA", businessName: null, cuit: "30-12345678-9" },
      },
      createdBy: { name: "Admin", username: "admin" },
      approvedBy: { name: "Admin", username: "admin" },
      paymentOrder: null,
      renditionItem: null,
      renditionReturn: null,
      reversalOf: null,
    });

    await service.createMovement(
      1,
      {
        type: CashMovementType.INCOME,
        amount: "20.00",
        counterpartyName: "Proveedor",
        counterpartyDocument: "30-12345678-9",
        counterpartyAddress: "Villa Minetti",
      },
      actor,
    );

    expect(tx.cashMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          counterpartyName: "Proveedor",
          counterpartyDocument: "30-12345678-9",
          counterpartyAddress: "Villa Minetti",
        }),
      }),
    );
    // Al registrar sólo se reserva el número; el PDF se arma al pedirlo
    expect(receiptPdf.generate).not.toHaveBeenCalled();
    expect(tx.cashReceipt.create).toHaveBeenCalledWith({
      data: { cashMovementId: 101, receiptNumber: "REC-2026-00000101" },
    });
  });

  it("generates the receipt on request only for a user who can access its cash box", async () => {
    prisma.cashMovement.findUnique.mockResolvedValue({
      id: 101,
      type: CashMovementType.EXPENSE,
      amount: new Prisma.Decimal("1500.5"),
      movementDate: new Date("2026-12-02T00:00:00.000Z"),
      description: "Compra de insumos",
      purpose: null,
      receiptNumber: "REC-2026-00000101",
      counterpartyName: "Ferretería",
      counterpartyDocument: "30-12345678-9",
      counterpartyAddress: null,
      cashBox: {
        companyId: 2,
        responsibleUserId: 9,
        company: { name: "RCM", businessName: "RCM SA" },
      },
      receipt: { receiptNumber: "REC-2026-00000101" },
      expenseCategory: { name: "Insumos" },
      paymentOrder: null,
      renditionItem: null,
      renditionReturn: null,
      reversalOf: null,
    });

    await expect(
      service.findMovementReceipt(101, { id: 9, companyId: 2, role: "USER" }),
    ).resolves.toEqual({
      buffer: Buffer.from("%PDF-test"),
      receiptNumber: "REC-2026-00000101",
    });
    expect(receiptPdf.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptNumber: "REC-2026-00000101",
        movementType: CashMovementType.EXPENSE,
        amount: "1500.50",
        companyName: "RCM SA",
        counterpartyName: "Ferretería",
        categoryName: "Insumos",
      }),
    );

    await expect(
      service.findMovementReceipt(101, { id: 10, companyId: 2, role: "USER" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
