import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import {
  CashMovementType,
  CashPaymentPurpose,
  CashRenditionStatus,
  PaymentOrderStatus,
  Role,
  Prisma,
} from "../../../generated/prisma/client";
import { CashReceiptPdfService } from "./cash-receipt-pdf.service";
import { PrismaService } from "@prisma/prisma.service";
import { CloseCashBoxDto } from "./dto/close-cash-box.dto";
import { CreateCashBoxDto } from "./dto/create-cash-box.dto";
import { CreateCashMovementDto } from "./dto/create-cash-movement.dto";
import { CreateCashRenditionDto } from "./dto/create-cash-rendition.dto";
import { CreateCashTransferDto } from "./dto/create-cash-transfer.dto";
import { CreatePaymentOrderDto } from "./dto/create-payment-order.dto";
import { CreateRenditionItemDto } from "./dto/create-rendition-item.dto";
import { ReverseCashMovementDto } from "./dto/reverse-cash-movement.dto";
import { ReturnCashRenditionDto } from "./dto/return-cash-rendition.dto";

export interface TreasuryActor {
  id: number;
  companyId: number;
  role: string;
}

@Injectable()
export class TreasuryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly receiptPdf: CashReceiptPdfService,
  ) {}

  async findCategories() {
    const categories = await this.prisma.cashExpenseCategory.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
    return { data: categories };
  }

  async findCustodianUsers() {
    const data = await this.prisma.user.findMany({
      where: {
        role: Role.USER,
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        username: true,
        companyId: true,
      },
      orderBy: [{ companyId: "asc" }, { name: "asc" }],
    });
    return { data };
  }

  async findCashBoxes(actor: TreasuryActor) {
    const where: Prisma.CashBoxWhereInput = {
      isActive: true,
      deletedAt: null,
    };
    if (actor.role !== Role.ADMIN) {
      where.companyId = actor.companyId;
      where.responsibleUserId = actor.id;
    }
    const boxes = await this.prisma.cashBox.findMany({
      where,
      include: {
        company: { select: { id: true, name: true, businessName: true } },
        custodianEmployee: {
          include: { person: { select: { firstName: true, lastName: true } } },
        },
        responsibleUser: {
          select: { id: true, name: true, username: true },
        },
      },
      orderBy: [{ companyId: "asc" }, { name: "asc" }],
    });

    const balances = await this.calculateBalances(
      this.prisma,
      boxes.map((box) => ({ id: box.id, initialBalance: box.initialBalance })),
    );

    return {
      data: boxes.map((box) => ({
        ...box,
        currentBalance: (balances.get(box.id) ?? new Prisma.Decimal(0)).toFixed(2),
      })),
    };
  }

  async createCashBox(dto: CreateCashBoxDto, actor: TreasuryActor) {
    const initialBalance = new Prisma.Decimal(dto.initialBalance);
    if (initialBalance.isNegative()) {
      throw new BadRequestException("El saldo inicial no puede ser negativo");
    }

    const company = await this.prisma.company.findFirst({
      where: { id: dto.companyId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!company) throw new NotFoundException("Empresa no encontrada");

    if (dto.parentId != null) {
      const parent = await this.prisma.cashBox.findFirst({
        where: {
          id: dto.parentId,
          companyId: dto.companyId,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, status: true },
      });
      if (!parent || parent.status !== "OPEN") {
        throw new BadRequestException("La caja principal no está disponible");
      }
    }

    if (dto.responsibleUserId != null) {
      if (dto.custodianEmployeeId == null) {
        throw new BadRequestException(
          "El usuario custodio debe estar asociado a un empleado",
        );
      }
      const responsibleUser = await this.prisma.user.findFirst({
        where: {
          id: dto.responsibleUserId,
          companyId: dto.companyId,
          role: Role.USER,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!responsibleUser) {
        throw new BadRequestException(
          "El usuario responsable debe estar activo y pertenecer a la empresa de la caja",
        );
      }
    }

    let responsibleName: string | undefined;
    if (dto.custodianEmployeeId != null) {
      const employee = await this.prisma.employee.findFirst({
        where: {
          id: dto.custodianEmployeeId,
          companyId: dto.companyId,
          status: "ACTIVE",
          isActive: true,
          deletedAt: null,
        },
        include: { person: { select: { firstName: true, lastName: true } } },
      });
      if (!employee) {
        throw new BadRequestException(
          "El empleado custodio debe estar activo y pertenecer a la empresa de la caja",
        );
      }
      responsibleName = `${employee.person.lastName} ${employee.person.firstName}`;
    }

    const data: Prisma.CashBoxUncheckedCreateInput = {
      name: dto.name.trim(),
      description: dto.description?.trim(),
      type: dto.type,
      initialBalance,
      companyId: dto.companyId,
      parentId: dto.parentId,
      custodianEmployeeId: dto.custodianEmployeeId,
      responsibleUserId: dto.responsibleUserId,
      createdById: actor.id,
      responsibleName,
      status: "OPEN",
      openedAt: new Date(),
    };
    const box = await this.prisma.cashBox.create({ data });
    return { data: { ...box, currentBalance: initialBalance.toFixed(2) } };
  }

  async findCashBoxMovements(
    cashBoxId: number,
    page = 1,
    limit = 50,
    actor: TreasuryActor,
  ) {
    await this.requireAccessibleCashBox(this.prisma, cashBoxId, actor);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.cashMovement.findMany({
        where: { cashBoxId },
        include: {
          expenseCategory: true,
          reversals: { select: { id: true } },
          createdBy: { select: { id: true, username: true } },
          approvedBy: { select: { id: true, username: true } },
          paymentOrder: {
            select: {
              id: true,
              number: true,
              payeeName: true,
              purpose: true,
            },
          },
          cashTransfer: { select: { id: true, number: true } },
        },
        orderBy: [{ movementDate: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.cashMovement.count({ where: { cashBoxId } }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findMovementReceipt(id: number, actor: TreasuryActor) {
    const movement = await this.prisma.cashMovement.findUnique({
      where: { id },
      include: {
        cashBox: { select: { companyId: true, responsibleUserId: true } },
        receipt: {
          select: { receiptNumber: true, content: true, sha256: true },
        },
      },
    });
    if (!movement) throw new NotFoundException("Movimiento no encontrado");
    this.assertCashBoxAccess(movement.cashBox, actor);
    if (!movement.receipt || !movement.receiptNumber) {
      throw new NotFoundException("El movimiento no tiene un recibo PDF");
    }
    if (movement.receipt.receiptNumber !== movement.receiptNumber) {
      throw new ConflictException(
        "El número de recibo no coincide con el movimiento",
      );
    }

    const buffer = Buffer.from(movement.receipt.content);
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    if (sha256 !== movement.receipt.sha256) {
      throw new ConflictException(
        "El recibo almacenado no pasó la verificación de integridad",
      );
    }
    return { buffer, receiptNumber: movement.receiptNumber };
  }

  async createMovement(
    cashBoxId: number,
    dto: CreateCashMovementDto,
    actor: TreasuryActor,
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (amount.isZero()) {
      throw new BadRequestException("El importe no puede ser cero");
    }
    if (dto.type !== CashMovementType.ADJUSTMENT && amount.isNegative()) {
      throw new BadRequestException("El importe debe ser positivo");
    }
    const counterpartyName = dto.counterpartyName?.trim();
    if (
      dto.type !== CashMovementType.ADJUSTMENT &&
      !counterpartyName
    ) {
      throw new BadRequestException(
        "El comprobante requiere identificar quién entrega o recibe el dinero",
      );
    }
    if (
      actor.role !== Role.ADMIN &&
      dto.type === CashMovementType.ADJUSTMENT
    ) {
      throw new ForbiddenException("Sólo ADMIN puede registrar ajustes");
    }

    this.validateMovementPurpose(dto.type, dto.purpose, dto.description);
    if (dto.type === CashMovementType.EXPENSE) {
      await this.requireExpenseCategory(dto.expenseCategoryCode);
    } else if (dto.expenseCategoryCode) {
      throw new BadRequestException(
        "La categoría de gasto sólo corresponde a egresos",
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [cashBoxId]);
      const box = await this.requireOpenCashBox(tx, cashBoxId);
      this.assertCashBoxAccess(box, actor);

      if (dto.type === CashMovementType.EXPENSE) {
        const balance = await this.calculateBalance(tx, box);
        if (balance.lt(amount)) {
          throw new ConflictException("La caja no tiene saldo suficiente");
        }
      } else if (dto.type === CashMovementType.ADJUSTMENT && amount.isNegative()) {
        const balance = await this.calculateBalance(tx, box);
        if (balance.plus(amount).isNegative()) {
          throw new ConflictException("El ajuste dejaría la caja con saldo negativo");
        }
      }

      const movement = await tx.cashMovement.create({
        data: {
          cashBoxId,
          type: dto.type,
          amount,
          description: dto.description?.trim(),
          counterpartyName,
          counterpartyDocument: dto.counterpartyDocument?.trim(),
          counterpartyAddress: dto.counterpartyAddress?.trim(),
          purpose: dto.purpose,
          expenseCategoryCode: dto.expenseCategoryCode,
          movementDate: dto.movementDate ? new Date(dto.movementDate) : new Date(),
          createdById: actor.id,
          approvedById: actor.role === Role.ADMIN ? actor.id : null,
        },
      });

      return {
        data: await this.issueMovementReceipt(tx, movement.id),
      };
    });
  }

  async createTransfer(dto: CreateCashTransferDto, actor: TreasuryActor) {
    if (dto.sourceCashBoxId === dto.destinationCashBoxId) {
      throw new BadRequestException("Las cajas de origen y destino deben diferir");
    }
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) throw new BadRequestException("El importe debe ser positivo");

    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [
        dto.sourceCashBoxId,
        dto.destinationCashBoxId,
      ]);
      const source = await this.requireOpenCashBox(tx, dto.sourceCashBoxId);
      const destination = await this.requireOpenCashBox(
        tx,
        dto.destinationCashBoxId,
      );
      if (source.companyId !== destination.companyId) {
        throw new BadRequestException(
          "Las transferencias sólo se permiten entre cajas de la misma empresa",
        );
      }

      const balance = await this.calculateBalance(tx, source);
      if (balance.lt(amount)) {
        throw new ConflictException("La caja de origen no tiene saldo suficiente");
      }

      const transfer = await tx.cashTransfer.create({
        data: {
          number: `TR-${randomUUID().toUpperCase()}`,
          sourceCashBoxId: source.id,
          destinationCashBoxId: destination.id,
          amount,
          description: dto.description?.trim(),
          createdById: actor.id,
        },
      });

      await tx.cashMovement.createMany({
        data: [
          {
            cashBoxId: source.id,
            type: CashMovementType.TRANSFER_OUT,
            amount,
            description: dto.description?.trim() ?? `Transferencia ${transfer.number}`,
            cashTransferId: transfer.id,
            createdById: actor.id,
            approvedById: actor.id,
          },
          {
            cashBoxId: destination.id,
            type: CashMovementType.TRANSFER_IN,
            amount,
            description: dto.description?.trim() ?? `Transferencia ${transfer.number}`,
            cashTransferId: transfer.id,
            createdById: actor.id,
            approvedById: actor.id,
          },
        ],
      });

      return { data: transfer };
    });
  }

  async findTransfers() {
    const data = await this.prisma.cashTransfer.findMany({
      include: {
        sourceCashBox: { select: { id: true, name: true } },
        destinationCashBox: { select: { id: true, name: true } },
        createdBy: { select: { id: true } },
        reversalOf: { select: { id: true, number: true } },
        reversals: { select: { id: true, number: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
    });
    return { data };
  }

  async reverseTransfer(
    id: number,
    dto: ReverseCashMovementDto,
    actor: TreasuryActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const transferRows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_transfers WHERE id = ${id} FOR UPDATE
      `;
      if (transferRows.length === 0) {
        throw new NotFoundException("Transferencia no encontrada");
      }
      const original = await tx.cashTransfer.findUnique({
        where: { id },
        include: { reversals: { select: { id: true } } },
      });
      if (!original) throw new NotFoundException("Transferencia no encontrada");
      if (original.reversalOfId != null) {
        throw new ConflictException("No se puede reversar una reversa");
      }
      if (original.reversals.length > 0) {
        throw new ConflictException("La transferencia ya fue reversada");
      }

      await this.lockCashBoxes(tx, [
        original.destinationCashBoxId,
        original.sourceCashBoxId,
      ]);
      const source = await this.requireOpenCashBox(
        tx,
        original.destinationCashBoxId,
      );
      const destination = await this.requireOpenCashBox(
        tx,
        original.sourceCashBoxId,
      );
      const balance = await this.calculateBalance(tx, source);
      if (balance.lt(original.amount)) {
        throw new ConflictException(
          "La caja receptora no tiene saldo suficiente para devolver la transferencia",
        );
      }

      const reversal = await tx.cashTransfer.create({
        data: {
          number: `TR-${randomUUID().toUpperCase()}`,
          sourceCashBoxId: source.id,
          destinationCashBoxId: destination.id,
          amount: original.amount,
          description: `Reversa ${original.number}: ${dto.reason.trim()}`,
          createdById: actor.id,
          reversalOfId: original.id,
        },
      });
      await tx.cashMovement.createMany({
        data: [
          {
            cashBoxId: source.id,
            type: CashMovementType.TRANSFER_OUT,
            amount: original.amount,
            description: `Reversa ${original.number}: ${dto.reason.trim()}`,
            cashTransferId: reversal.id,
            createdById: actor.id,
            approvedById: actor.id,
          },
          {
            cashBoxId: destination.id,
            type: CashMovementType.TRANSFER_IN,
            amount: original.amount,
            description: `Reversa ${original.number}: ${dto.reason.trim()}`,
            cashTransferId: reversal.id,
            createdById: actor.id,
            approvedById: actor.id,
          },
        ],
      });
      return { data: reversal };
    });
  }

  async createPaymentOrder(dto: CreatePaymentOrderDto, actor: TreasuryActor) {
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) throw new BadRequestException("El importe debe ser positivo");
    this.validatePayee(dto.payeeCompanyId, dto.payeeEmployeeId, dto.purpose);

    const box = await this.requireOpenCashBox(this.prisma, dto.cashBoxId);
    if (box.companyId !== dto.companyId) {
      throw new BadRequestException(
        "La caja y la orden de pago deben pertenecer a la misma empresa",
      );
    }

    const company = await this.prisma.company.findFirst({
      where: { id: dto.companyId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!company) throw new NotFoundException("Empresa emisora no encontrada");

    let payeeName: string;
    let payeeDocument: string | undefined;
    let payeeAddress: string | undefined;
    if (dto.payeeCompanyId != null) {
      const payee = await this.prisma.company.findFirst({
        where: { id: dto.payeeCompanyId, isActive: true, deletedAt: null },
        select: {
          name: true,
          businessName: true,
          cuit: true,
          addresses: {
            where: { isActive: true },
            orderBy: { id: "asc" },
            take: 1,
            select: {
              street: true,
              number: true,
              floor: true,
              apartment: true,
              neighborhood: true,
              city: { select: { name: true } },
            },
          },
        },
      });
      if (!payee) throw new NotFoundException("Empresa destinataria no encontrada");
      payeeName = payee.businessName ?? payee.name;
      payeeDocument = payee.cuit;
      payeeAddress = this.formatReceiptAddress(payee.addresses[0]);
    } else {
      const employee = await this.prisma.employee.findFirst({
        where: {
          id: dto.payeeEmployeeId,
          companyId: dto.companyId,
          status: "ACTIVE",
          isActive: true,
          deletedAt: null,
        },
        include: {
          person: {
            select: {
              firstName: true,
              lastName: true,
              dni: true,
              cuil: true,
              address: {
                select: {
                  street: true,
                  number: true,
                  floor: true,
                  apartment: true,
                  neighborhood: true,
                  city: { select: { name: true } },
                },
              },
            },
          },
        },
      });
      if (!employee) {
        throw new BadRequestException(
          "El empleado destinatario debe estar activo y pertenecer a la empresa emisora",
        );
      }
      payeeName = `${employee.person.lastName} ${employee.person.firstName}`;
      payeeDocument = employee.person.cuil ?? employee.person.dni ?? undefined;
      payeeAddress = this.formatReceiptAddress(employee.person.address);
    }

    if (dto.purpose === CashPaymentPurpose.EXPENSE) {
      await this.requireExpenseCategory(dto.expenseCategoryCode);
    } else if (dto.expenseCategoryCode) {
      throw new BadRequestException(
        "La categoría de gasto sólo corresponde a pagos de tipo gasto",
      );
    }

    const data: Prisma.PaymentOrderUncheckedCreateInput = {
      number: `OP-${randomUUID().toUpperCase()}`,
      payeeName,
      payeeDocument,
      payeeAddress,
      amount,
      concept: dto.concept.trim(),
      purpose: dto.purpose,
      expenseCategoryCode: dto.expenseCategoryCode,
      cashBoxId: box.id,
      companyId: dto.companyId,
      payeeCompanyId: dto.payeeCompanyId,
      payeeEmployeeId: dto.payeeEmployeeId,
      createdById: actor.id,
      status: PaymentOrderStatus.PENDING,
    };
    return this.prisma.$transaction(
      async (tx) => {
        await this.lockCashBoxes(tx, [box.id]);
        await this.requireOpenCashBox(tx, box.id);
        if (
          dto.purpose === CashPaymentPurpose.EMPLOYEE_ADVANCE &&
          dto.payeeEmployeeId != null
        ) {
          const unfinishedRendition = await tx.cashRendition.findFirst({
            where: {
              cashBoxId: box.id,
              employeeId: dto.payeeEmployeeId,
              advancePaymentOrderId: null,
              status: {
                in: [CashRenditionStatus.DRAFT, CashRenditionStatus.SUBMITTED],
              },
            },
            select: { id: true },
          });
          if (unfinishedRendition) {
            throw new ConflictException(
              "No se puede emitir un adelanto mientras el empleado tenga una rendición sin adelanto pendiente",
            );
          }
        }
        return { data: await tx.paymentOrder.create({ data }) };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async findPaymentOrders() {
    const orders = await this.prisma.paymentOrder.findMany({
      include: {
        company: { select: { id: true, name: true, businessName: true } },
        payeeCompany: { select: { id: true, name: true, businessName: true } },
        payeeEmployee: {
          include: { person: { select: { firstName: true, lastName: true } } },
        },
        cashBox: { select: { id: true, name: true } },
        renditions: {
          where: {
            status: {
              in: [CashRenditionStatus.APPROVED, CashRenditionStatus.SUBMITTED],
            },
          },
          select: { status: true, totalAmount: true, returnedAmount: true },
        },
      },
      orderBy: [{ issueDate: "desc" }, { id: "desc" }],
      take: 200,
    });
    const data = orders.map(({ renditions, ...order }) => ({
      ...order,
      advanceReconciliation:
        order.purpose === CashPaymentPurpose.EMPLOYEE_ADVANCE &&
        order.status === PaymentOrderStatus.PAID
          ? this.calculateAdvanceReconciliation(order.amount, renditions)
          : undefined,
    }));
    return { data };
  }

  async findAvailableAdvances(cashBoxId: number, actor: TreasuryActor) {
    const box = await this.requireAccessibleCashBox(
      this.prisma,
      cashBoxId,
      actor,
    );
    if (box.status !== "OPEN") {
      throw new ConflictException("La caja está cerrada");
    }

    const orders = await this.prisma.paymentOrder.findMany({
      where: {
        cashBoxId,
        companyId: box.companyId,
        status: PaymentOrderStatus.PAID,
        purpose: CashPaymentPurpose.EMPLOYEE_ADVANCE,
        payeeEmployeeId:
          box.custodianEmployeeId ??
          (actor.role === Role.ADMIN ? { not: null } : null),
      },
      include: {
        payeeEmployee: {
          include: { person: { select: { firstName: true, lastName: true } } },
        },
        renditions: {
          where: {
            status: {
              in: [CashRenditionStatus.APPROVED, CashRenditionStatus.SUBMITTED],
            },
          },
          select: { status: true, totalAmount: true, returnedAmount: true },
        },
      },
      orderBy: [{ issueDate: "asc" }, { id: "asc" }],
    });

    const data = orders
      .map(({ renditions, ...order }) => ({
        ...order,
        advanceReconciliation: this.calculateAdvanceReconciliation(
          order.amount,
          renditions,
        ),
      }))
      .filter((order) => order.advanceReconciliation.availableAmount.gt(0))
      .map((order) => ({
        ...order,
        advanceReconciliation: {
          advanceAmount: order.advanceReconciliation.advanceAmount.toFixed(2),
          expensesAmount: order.advanceReconciliation.expensesAmount.toFixed(2),
          returnedAmount: order.advanceReconciliation.returnedAmount.toFixed(2),
          reconciledAmount:
            order.advanceReconciliation.reconciledAmount.toFixed(2),
          remainingAmount: order.advanceReconciliation.remainingAmount.toFixed(2),
          reservedAmount: order.advanceReconciliation.reservedAmount.toFixed(2),
          availableAmount: order.advanceReconciliation.availableAmount.toFixed(2),
        },
      }));
    return { data };
  }

  async payPaymentOrder(id: number, actor: TreasuryActor) {
    const current = await this.prisma.paymentOrder.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException("Orden de pago no encontrada");
    if (current.cashBoxId == null) {
      throw new BadRequestException("La orden no tiene una caja asignada");
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [current.cashBoxId]);
      await this.lockPaymentOrder(tx, id);
      const existing = await tx.paymentOrder.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException("Orden de pago no encontrada");
      if (existing.status !== PaymentOrderStatus.PENDING) {
        throw new ConflictException("La orden no está pendiente de pago");
      }
      if (existing.cashBoxId == null) {
        throw new BadRequestException("La orden no tiene una caja asignada");
      }

      const box = await this.requireOpenCashBox(tx, existing.cashBoxId);
      const balance = await this.calculateBalance(tx, box);
      if (balance.lt(existing.amount)) {
        throw new ConflictException("La caja no tiene saldo suficiente");
      }

      const movement = await tx.cashMovement.create({
        data: {
          cashBoxId: box.id,
          type: CashMovementType.EXPENSE,
          amount: existing.amount,
          description: existing.concept,
          counterpartyName: existing.payeeName,
          counterpartyDocument: existing.payeeDocument,
          counterpartyAddress: existing.payeeAddress,
          purpose: existing.purpose ?? CashPaymentPurpose.OTHER,
          expenseCategoryCode: existing.expenseCategoryCode,
          paymentOrderId: existing.id,
          createdById: existing.createdById,
          approvedById: actor.id,
        },
      });
      const order = await tx.paymentOrder.update({
        where: { id },
        data: {
          status: PaymentOrderStatus.PAID,
          paymentDate: new Date(),
          paidById: actor.id,
        },
      });
      const withReceipt = await this.issueMovementReceipt(tx, movement.id);
      return { data: { order, movement: withReceipt } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async reversePaymentOrder(
    id: number,
    dto: ReverseCashMovementDto,
    actor: TreasuryActor,
  ) {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException("Sólo ADMIN puede reversar pagos");
    }

    const current = await this.prisma.paymentOrder.findUnique({
      where: { id },
      select: { cashBoxId: true },
    });
    if (!current) throw new NotFoundException("Orden de pago no encontrada");
    if (current.cashBoxId == null) {
      throw new ConflictException("La orden no tiene una caja asociada");
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [current.cashBoxId]);
      await this.lockPaymentOrder(tx, id);
      const order = await tx.paymentOrder.findUnique({
        where: { id },
        include: {
          movement: { include: { reversals: { select: { id: true } } } },
        },
      });
      if (!order) throw new NotFoundException("Orden de pago no encontrada");
      if (order.status !== PaymentOrderStatus.PAID) {
        throw new ConflictException(
          "Sólo se pueden reversar órdenes que ya fueron pagadas",
        );
      }
      if (!order.movement) {
        throw new ConflictException(
          "No se encontró el movimiento asociado al pago",
        );
      }
      if (order.movement.reversals.length > 0) {
        throw new ConflictException("El pago ya fue reversado");
      }
      if (order.cashBoxId == null) {
        throw new ConflictException("La orden no tiene una caja asociada");
      }
      if (order.purpose === CashPaymentPurpose.EMPLOYEE_ADVANCE) {
        const linkedRenditions = await tx.cashRendition.count({
          where: { advancePaymentOrderId: id },
        });
        if (linkedRenditions > 0) {
          throw new ConflictException(
            "No se puede reversar un adelanto que ya tiene rendiciones asociadas",
          );
        }
      }

      const box = await this.requireOpenCashBox(tx, order.cashBoxId);
      const movement = await tx.cashMovement.create({
        data: {
          cashBoxId: box.id,
          type: CashMovementType.INCOME,
          amount: order.movement.amount,
          description: `Devolución de pago ${order.number}: ${dto.reason.trim()}`,
          counterpartyName: order.payeeName,
          counterpartyDocument: order.payeeDocument,
          counterpartyAddress: order.payeeAddress,
          movementDate: new Date(),
          createdById: actor.id,
          approvedById: actor.id,
          reversalOfId: order.movement.id,
        },
      });
      const updated = await tx.paymentOrder.update({
        where: { id },
        data: {
          status: PaymentOrderStatus.REVERSED,
          reversedById: actor.id,
          reversedAt: new Date(),
          reversalReason: dto.reason.trim(),
        },
      });
      const withReceipt = await this.issueMovementReceipt(tx, movement.id);
      return { data: { order: updated, movement: withReceipt } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async createRendition(dto: CreateCashRenditionDto, actor: TreasuryActor) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [dto.cashBoxId]);
      const box = await this.requireOpenCashBox(tx, dto.cashBoxId);
      this.assertCashBoxAccess(box, actor);
      const employee = await tx.employee.findFirst({
        where: {
          id: dto.employeeId,
          companyId: box.companyId,
          status: "ACTIVE",
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!employee) {
        throw new BadRequestException(
          "El empleado debe estar activo y pertenecer a la empresa de la caja",
        );
      }
      if (
        box.custodianEmployeeId != null &&
        box.custodianEmployeeId !== employee.id
      ) {
        throw new BadRequestException(
          "La rendición debe corresponder al empleado custodio de la caja",
        );
      }
      if (
        actor.role !== Role.ADMIN &&
        box.custodianEmployeeId !== employee.id
      ) {
        throw new ForbiddenException(
          "La rendición debe corresponder al empleado custodio de la caja",
        );
      }

      if (dto.advancePaymentOrderId != null) {
        await this.lockPaymentOrder(tx, dto.advancePaymentOrderId);
        const advance = await tx.paymentOrder.findUnique({
          where: { id: dto.advancePaymentOrderId },
          select: {
            amount: true,
            cashBoxId: true,
            companyId: true,
            payeeEmployeeId: true,
            purpose: true,
            status: true,
          },
        });
        if (
          !advance ||
          advance.status !== PaymentOrderStatus.PAID ||
          advance.purpose !== CashPaymentPurpose.EMPLOYEE_ADVANCE ||
          advance.cashBoxId !== box.id ||
          advance.companyId !== box.companyId ||
          advance.payeeEmployeeId !== employee.id
        ) {
          throw new BadRequestException(
            "El adelanto debe estar pagado al empleado y pertenecer a la misma caja",
          );
        }
        const reconciliation = await this.getAdvanceReconciliation(
          tx,
          dto.advancePaymentOrderId,
        );
        if (!reconciliation.availableAmount.gt(0)) {
          throw new ConflictException("El adelanto ya está totalmente conciliado");
        }
      } else {
        await this.assertNoPendingEmployeeAdvances(
          tx,
          box.id,
          box.companyId,
          employee.id,
        );
      }

      const data: Prisma.CashRenditionUncheckedCreateInput = {
        number: `REN-${randomUUID().toUpperCase()}`,
        cashBoxId: box.id,
        employeeId: employee.id,
        advancePaymentOrderId: dto.advancePaymentOrderId,
        description: dto.description?.trim(),
        status: CashRenditionStatus.DRAFT,
      };
      return { data: await tx.cashRendition.create({ data }) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async findRenditions(actor: TreasuryActor) {
    const data = await this.prisma.cashRendition.findMany({
      where:
        actor.role === Role.ADMIN
          ? undefined
          : {
              cashBox: {
                is: {
                  companyId: actor.companyId,
                  responsibleUserId: actor.id,
                },
              },
            },
      include: {
        cashBox: { select: { id: true, name: true } },
        advancePaymentOrder: {
          select: { id: true, number: true, amount: true },
        },
        employee: {
          include: { person: { select: { firstName: true, lastName: true } } },
        },
        submittedBy: { select: { id: true } },
        approvedBy: { select: { id: true } },
        rejectedBy: { select: { id: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
    });
    return { data };
  }

  async findRendition(id: number, actor: TreasuryActor) {
    const data = await this.prisma.cashRendition.findUnique({
      where: { id },
      include: {
        cashBox: {
          select: {
            id: true,
            name: true,
            companyId: true,
            responsibleUserId: true,
          },
        },
        advancePaymentOrder: {
          select: { id: true, number: true, amount: true },
        },
        employee: {
          include: { person: { select: { firstName: true, lastName: true } } },
        },
        submittedBy: { select: { id: true } },
        approvedBy: { select: { id: true } },
        rejectedBy: { select: { id: true } },
        returnMovements: {
          select: {
            id: true,
            amount: true,
            receiptNumber: true,
            movementDate: true,
            createdBy: { select: { id: true, username: true } },
          },
          orderBy: { movementDate: "asc" },
        },
        items: {
          include: {
            expenseCategory: true,
            movements: { select: { id: true, receiptNumber: true } },
          },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!data) throw new NotFoundException("Rendición no encontrada");
    this.assertCashBoxAccess(data.cashBox, actor);
    const advanceReconciliation =
      data.advancePaymentOrderId != null
        ? await this.getAdvanceReconciliation(
            this.prisma,
            data.advancePaymentOrderId,
          )
        : null;
    return {
      data: {
        ...data,
        advanceReconciliation: advanceReconciliation
          ? {
              advanceAmount: advanceReconciliation.advanceAmount.toFixed(2),
              expensesAmount: advanceReconciliation.expensesAmount.toFixed(2),
              returnedAmount: advanceReconciliation.returnedAmount.toFixed(2),
              reconciledAmount:
                advanceReconciliation.reconciledAmount.toFixed(2),
              reservedAmount:
                advanceReconciliation.reservedAmount.toFixed(2),
              availableAmount:
                advanceReconciliation.availableAmount.toFixed(2),
              remainingAmount:
                advanceReconciliation.remainingAmount.toFixed(2),
            }
          : null,
      },
    };
  }

  async addRenditionItem(
    renditionId: number,
    dto: CreateRenditionItemDto,
    actor: TreasuryActor,
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) throw new BadRequestException("El importe debe ser positivo");
    await this.requireExpenseCategory(dto.expenseCategoryCode);

    const item = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_renditions WHERE id = ${renditionId} FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new NotFoundException("Rendición no encontrada");
      }
      const rendition = await tx.cashRendition.findUnique({
        where: { id: renditionId },
        select: {
          status: true,
          cashBoxId: true,
          cashBox: {
            select: {
              companyId: true,
              responsibleUserId: true,
            },
          },
        },
      });
      if (rendition?.status !== CashRenditionStatus.DRAFT) {
        throw new ConflictException("Sólo se pueden editar rendiciones en borrador");
      }
      this.assertCashBoxAccess(rendition.cashBox, actor);
      await this.lockCashBoxes(tx, [rendition.cashBoxId]);
      await this.requireOpenCashBox(tx, rendition.cashBoxId);
      return tx.cashRenditionItem.create({
        data: {
          renditionId,
          description: dto.description.trim(),
          expenseCategoryCode: dto.expenseCategoryCode,
          category: dto.expenseCategoryCode,
          amount,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : null,
          receiptNumber: dto.receiptNumber?.trim(),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    return { data: item };
  }

  async submitRendition(id: number, actor: TreasuryActor) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_renditions WHERE id = ${id} FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new NotFoundException("Rendición no encontrada");
      }
      const rendition = await tx.cashRendition.findUnique({
        where: { id },
        include: { items: true, cashBox: true },
      });
      if (!rendition) throw new NotFoundException("Rendición no encontrada");
      this.assertCashBoxAccess(rendition.cashBox, actor);
      await this.lockCashBoxes(tx, [rendition.cashBoxId]);
      await this.requireOpenCashBox(tx, rendition.cashBoxId);
      if (rendition.status !== CashRenditionStatus.DRAFT) {
        throw new ConflictException("La rendición ya fue presentada");
      }
      if (rendition.items.length === 0) {
        throw new BadRequestException("La rendición debe incluir gastos");
      }

      const total = rendition.items.reduce(
        (sum, item) => sum.plus(item.amount),
        new Prisma.Decimal(0),
      );
      if (rendition.advancePaymentOrderId != null) {
        await this.lockPaymentOrder(tx, rendition.advancePaymentOrderId);
        const advance = await tx.paymentOrder.findUnique({
          where: { id: rendition.advancePaymentOrderId },
          select: {
            cashBoxId: true,
            payeeEmployeeId: true,
            purpose: true,
            status: true,
          },
        });
        if (
          !advance ||
          advance.status !== PaymentOrderStatus.PAID ||
          advance.purpose !== CashPaymentPurpose.EMPLOYEE_ADVANCE ||
          advance.cashBoxId !== rendition.cashBoxId ||
          advance.payeeEmployeeId !== rendition.employeeId
        ) {
          throw new ConflictException(
            "El adelanto ya no está disponible para presentar esta rendición",
          );
        }
        const reconciliation = await this.getAdvanceReconciliation(
          tx,
          rendition.advancePaymentOrderId,
        );
        if (total.gt(reconciliation.availableAmount)) {
          throw new ConflictException(
            `Los gastos superan el saldo disponible del adelanto (${reconciliation.availableAmount.toFixed(2)})`,
          );
        }
      } else {
        await this.assertNoPendingEmployeeAdvances(
          tx,
          rendition.cashBoxId,
          rendition.cashBox.companyId,
          rendition.employeeId,
        );
      }

      const updated = await tx.cashRendition.update({
        where: { id },
        data: {
          status: CashRenditionStatus.SUBMITTED,
          totalAmount: total,
          submittedById: actor.id,
          submittedAt: new Date(),
        },
      });
      return { data: updated };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async returnRenditionBalance(
    id: number,
    dto: ReturnCashRenditionDto,
    actor: TreasuryActor,
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) {
      throw new BadRequestException("El importe devuelto debe ser positivo");
    }

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_renditions WHERE id = ${id} FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new NotFoundException("Rendición no encontrada");
      }
      const rendition = await tx.cashRendition.findUnique({
        where: { id },
        include: {
          cashBox: true,
          employee: {
            include: {
              person: {
                include: {
                  address: {
                    include: { city: { select: { name: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!rendition) throw new NotFoundException("Rendición no encontrada");
      this.assertCashBoxAccess(rendition.cashBox, actor);
      if (rendition.status !== CashRenditionStatus.APPROVED) {
        throw new ConflictException(
          "La devolución sólo puede registrarse después de aprobar la rendición",
        );
      }
      if (rendition.advancePaymentOrderId == null) {
        throw new ConflictException(
          "Sólo se pueden devolver fondos vinculados a un adelanto",
        );
      }

      await this.lockCashBoxes(tx, [rendition.cashBoxId]);
      const box = await this.requireOpenCashBox(tx, rendition.cashBoxId);
      this.assertCashBoxAccess(box, actor);
      await this.lockPaymentOrder(tx, rendition.advancePaymentOrderId);
      const advance = await tx.paymentOrder.findUnique({
        where: { id: rendition.advancePaymentOrderId },
        select: {
          amount: true,
          cashBoxId: true,
          payeeEmployeeId: true,
          purpose: true,
          status: true,
        },
      });
      if (
        !advance ||
        advance.status !== PaymentOrderStatus.PAID ||
        advance.purpose !== CashPaymentPurpose.EMPLOYEE_ADVANCE ||
        advance.cashBoxId !== box.id ||
        advance.payeeEmployeeId !== rendition.employeeId
      ) {
        throw new ConflictException(
          "El adelanto ya no está disponible para recibir devoluciones",
        );
      }
      const reconciliation = await this.getAdvanceReconciliation(
        tx,
        rendition.advancePaymentOrderId,
      );
      if (amount.gt(reconciliation.availableAmount)) {
        throw new ConflictException(
          `La devolución supera el saldo disponible del adelanto (${reconciliation.availableAmount.toFixed(2)})`,
        );
      }

      const movement = await tx.cashMovement.create({
        data: {
          cashBoxId: box.id,
          type: CashMovementType.INCOME,
          amount,
          description:
            dto.description?.trim() ||
            `Devolución de saldo de rendición ${rendition.number}`,
          counterpartyName: rendition.employee
            ? `${rendition.employee.person.lastName} ${rendition.employee.person.firstName}`
            : "Empleado",
          counterpartyDocument:
            rendition.employee?.person.cuil ??
            rendition.employee?.person.dni ??
            null,
          counterpartyAddress: rendition.employee?.person.address
            ? this.formatReceiptAddress(rendition.employee.person.address)
            : null,
          movementDate: new Date(),
          createdById: actor.id,
          approvedById: actor.role === Role.ADMIN ? actor.id : null,
          renditionReturnId: rendition.id,
        },
      });
      const updated = await tx.cashRendition.update({
        where: { id },
        data: {
          returnedAmount: { increment: amount },
          returnedAt: new Date(),
          returnedById: actor.id,
        },
      });
      const withReceipt = await this.issueMovementReceipt(tx, movement.id);
      return { data: { rendition: updated, movement: withReceipt } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async approveRendition(id: number, actor: TreasuryActor) {
    return this.prisma.$transaction(async (tx) => {
      const renditionRows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_renditions WHERE id = ${id} FOR UPDATE
      `;
      if (renditionRows.length === 0) {
        throw new NotFoundException("Rendición no encontrada");
      }
      const rendition = await tx.cashRendition.findUnique({
        where: { id },
        include: {
          items: true,
          employee: {
            include: {
              person: {
                include: {
                  address: {
                    include: { city: { select: { name: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!rendition) throw new NotFoundException("Rendición no encontrada");
      if (rendition.status !== CashRenditionStatus.SUBMITTED) {
        throw new ConflictException("La rendición no está pendiente de aprobación");
      }
      if (rendition.submittedById === actor.id) {
        throw new ConflictException("No podés aprobar tu propia rendición");
      }

      await this.lockCashBoxes(tx, [rendition.cashBoxId]);
      const box = await this.requireOpenCashBox(tx, rendition.cashBoxId);
      const total = rendition.items.reduce(
        (sum, item) => sum.plus(item.amount),
        new Prisma.Decimal(0),
      );
      if (rendition.advancePaymentOrderId != null) {
        await this.lockPaymentOrder(tx, rendition.advancePaymentOrderId);
        const advance = await tx.paymentOrder.findUnique({
          where: { id: rendition.advancePaymentOrderId },
          select: {
            amount: true,
            cashBoxId: true,
            payeeEmployeeId: true,
            purpose: true,
            status: true,
          },
        });
        if (
          !advance ||
          advance.status !== PaymentOrderStatus.PAID ||
          advance.purpose !== CashPaymentPurpose.EMPLOYEE_ADVANCE ||
          advance.cashBoxId !== box.id ||
          advance.payeeEmployeeId !== rendition.employeeId
        ) {
          throw new ConflictException(
            "El adelanto ya no está disponible para esta rendición",
          );
        }
        const reconciliation = await this.getAdvanceReconciliation(
          tx,
          rendition.advancePaymentOrderId,
        );
        const otherReservedAmount = reconciliation.reservedAmount.minus(
          rendition.totalAmount,
        );
        if (
          total.gt(
            reconciliation.remainingAmount.minus(otherReservedAmount),
          )
        ) {
          throw new ConflictException(
            `Los gastos superan el saldo disponible del adelanto (${reconciliation.remainingAmount.minus(otherReservedAmount).toFixed(2)})`,
          );
        }
      } else {
        await this.assertNoPendingEmployeeAdvances(
          tx,
          box.id,
          box.companyId,
          rendition.employeeId,
        );
        const balance = await this.calculateBalance(tx, box);
        if (balance.lt(total)) {
          throw new ConflictException(
            "La caja no tiene saldo suficiente para contabilizar la rendición",
          );
        }
      }

      const movements = [];
      if (rendition.advancePaymentOrderId == null) {
        for (const item of rendition.items) {
          const movement = await tx.cashMovement.create({
            data: {
              cashBoxId: box.id,
              type: CashMovementType.EXPENSE,
              amount: item.amount,
              description: item.description,
              counterpartyName: rendition.employee
                ? `${rendition.employee.person.lastName} ${rendition.employee.person.firstName}`
                : "Empleado",
              counterpartyDocument:
                rendition.employee?.person.cuil ??
                rendition.employee?.person.dni ??
                null,
              counterpartyAddress: rendition.employee?.person.address
                ? this.formatReceiptAddress(rendition.employee.person.address)
                : null,
              purpose: CashPaymentPurpose.EXPENSE,
              expenseCategoryCode: item.expenseCategoryCode,
              movementDate: new Date(),
              createdById: rendition.submittedById,
              approvedById: actor.id,
              renditionItemId: item.id,
            },
          });
          movements.push(movement);
        }
      }

      const updated = await tx.cashRendition.update({
        where: { id },
        data: {
          status: CashRenditionStatus.APPROVED,
          totalAmount: total,
          approvedById: actor.id,
          approvedAt: new Date(),
        },
      });
      const withReceipts = [];
      for (const movement of movements) {
        withReceipts.push(await this.issueMovementReceipt(tx, movement.id));
      }
      return { data: { rendition: updated, movements: withReceipts } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async rejectRendition(
    id: number,
    dto: ReverseCashMovementDto,
    actor: TreasuryActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_renditions WHERE id = ${id} FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new NotFoundException("Rendición no encontrada");
      }
      const rendition = await tx.cashRendition.findUnique({ where: { id } });
      if (!rendition) throw new NotFoundException("Rendición no encontrada");
      if (rendition.status !== CashRenditionStatus.SUBMITTED) {
        throw new ConflictException("La rendición no está pendiente de revisión");
      }
      if (rendition.submittedById === actor.id) {
        throw new ConflictException("No podés rechazar tu propia rendición");
      }
      const updated = await tx.cashRendition.update({
        where: { id },
        data: {
          status: CashRenditionStatus.REJECTED,
          rejectionReason: dto.reason.trim(),
          rejectedById: actor.id,
        },
      });
      return { data: updated };
    });
  }

  async closeCashBox(id: number, dto: CloseCashBoxDto, actor: TreasuryActor) {
    const countedBalance = new Prisma.Decimal(dto.countedBalance);
    return this.prisma.$transaction(async (tx) => {
      await this.lockCashBoxes(tx, [id]);
      const box = await this.requireOpenCashBox(tx, id);
      const pendingRenditions = await tx.cashRendition.count({
        where: {
          cashBoxId: id,
          status: {
            in: [CashRenditionStatus.DRAFT, CashRenditionStatus.SUBMITTED],
          },
        },
      });
      if (pendingRenditions > 0) {
        throw new ConflictException(
          "No se puede cerrar una caja con rendiciones pendientes",
        );
      }
      const pendingPaymentOrders = await tx.paymentOrder.count({
        where: { cashBoxId: id, status: PaymentOrderStatus.PENDING },
      });
      if (pendingPaymentOrders > 0) {
        throw new ConflictException(
          "No se puede cerrar una caja con órdenes de pago pendientes",
        );
      }
      const advances = await tx.paymentOrder.findMany({
        where: {
          cashBoxId: id,
          status: PaymentOrderStatus.PAID,
          purpose: CashPaymentPurpose.EMPLOYEE_ADVANCE,
        },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      for (const advance of advances) {
        await this.lockPaymentOrder(tx, advance.id);
        const reconciliation = await this.getAdvanceReconciliation(
          tx,
          advance.id,
        );
        if (reconciliation.remainingAmount.gt(0)) {
          throw new ConflictException(
            "No se puede cerrar la caja mientras haya adelantos sin conciliar",
          );
        }
      }
      const systemBalance = await this.calculateBalance(tx, box);
      const closure = await tx.cashBoxClosure.create({
        data: {
          cashBoxId: id,
          systemBalance,
          countedBalance,
          difference: countedBalance.minus(systemBalance),
          observations: dto.observations?.trim(),
          closedById: actor.id,
        },
      });
      await tx.cashBox.update({
        where: { id },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      return { data: closure };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async reverseMovement(
    id: number,
    dto: ReverseCashMovementDto,
    actor: TreasuryActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const movementRows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_movements WHERE id = ${id} FOR UPDATE
      `;
      if (movementRows.length === 0) {
        throw new NotFoundException("Movimiento no encontrado");
      }
      const original = await tx.cashMovement.findUnique({
        where: { id },
        include: { reversals: { select: { id: true } } },
      });
      if (!original) throw new NotFoundException("Movimiento no encontrado");
      if (original.reversalOfId != null) {
        throw new ConflictException("No se puede reversar una reversa");
      }
      if (original.reversals.length > 0) {
        throw new ConflictException("El movimiento ya fue reversado");
      }
      if (
        original.type === CashMovementType.TRANSFER_IN ||
        original.type === CashMovementType.TRANSFER_OUT ||
        original.type === CashMovementType.OPENING_BALANCE ||
        original.paymentOrderId != null ||
        original.renditionItemId != null ||
        original.cashTransferId != null
      ) {
        throw new ConflictException(
          "Este movimiento debe revertirse desde su operación de origen",
        );
      }

      await this.lockCashBoxes(tx, [original.cashBoxId]);
      const box = await this.requireOpenCashBox(tx, original.cashBoxId);
      const reverseType =
        original.type === CashMovementType.INCOME
          ? CashMovementType.EXPENSE
          : original.type === CashMovementType.EXPENSE
            ? CashMovementType.INCOME
            : CashMovementType.ADJUSTMENT;
      const reverseAmount =
        original.type === CashMovementType.ADJUSTMENT
          ? original.amount.negated()
          : original.amount;

      if (reverseType === CashMovementType.EXPENSE) {
        const balance = await this.calculateBalance(tx, box);
        if (balance.lt(reverseAmount)) {
          throw new ConflictException("La caja no tiene saldo suficiente para reversar");
        }
      } else if (
        reverseType === CashMovementType.ADJUSTMENT &&
        reverseAmount.isNegative()
      ) {
        const balance = await this.calculateBalance(tx, box);
        if (balance.plus(reverseAmount).isNegative()) {
          throw new ConflictException("La reversa dejaría la caja con saldo negativo");
        }
      }

      const reversal = await tx.cashMovement.create({
        data: {
          cashBoxId: original.cashBoxId,
          type: reverseType,
          amount: reverseAmount,
          description: `Reversa de movimiento ${original.id}: ${dto.reason.trim()}`,
          counterpartyName: original.counterpartyName,
          counterpartyDocument: original.counterpartyDocument,
          counterpartyAddress: original.counterpartyAddress,
          purpose: original.purpose,
          expenseCategoryCode: original.expenseCategoryCode,
          reversalOfId: original.id,
          createdById: actor.id,
          approvedById: actor.id,
        },
      });
      return { data: await this.issueMovementReceipt(tx, reversal.id) };
    });
  }

  private assertCashBoxAccess(
    box: { companyId: number; responsibleUserId: number | null },
    actor: TreasuryActor,
  ) {
    if (
      actor.role !== Role.ADMIN &&
      (actor.role !== Role.USER ||
        box.companyId !== actor.companyId ||
        box.responsibleUserId !== actor.id)
    ) {
      throw new NotFoundException("Caja no encontrada");
    }
  }

  private async requireAccessibleCashBox(
    client: Prisma.TransactionClient | PrismaService,
    id: number,
    actor: TreasuryActor,
  ) {
    const box = await this.requireCashBox(client, id);
    this.assertCashBoxAccess(box, actor);
    return box;
  }

  private validateMovementPurpose(
    type: CashMovementType,
    purpose: CashPaymentPurpose | undefined,
    description?: string,
  ) {
    if (type === CashMovementType.INCOME) {
      if (purpose) {
        throw new BadRequestException("Un ingreso no lleva finalidad de egreso");
      }
      return;
    }
    if (type === CashMovementType.ADJUSTMENT) {
      if (!description?.trim()) {
        throw new BadRequestException("El ajuste requiere un motivo");
      }
      if (purpose) {
        throw new BadRequestException("Un ajuste no lleva finalidad de pago");
      }
      return;
    }
    if (
      purpose !== CashPaymentPurpose.EXPENSE &&
      purpose !== CashPaymentPurpose.OTHER
    ) {
      throw new BadRequestException(
        "Los adelantos y sueldos deben registrarse como órdenes de pago a empleados",
      );
    }
    if (purpose === CashPaymentPurpose.OTHER && !description?.trim()) {
      throw new BadRequestException("El pago de tipo otros requiere una explicación");
    }
  }

  private validatePayee(
    payeeCompanyId: number | undefined,
    payeeEmployeeId: number | undefined,
    purpose: CashPaymentPurpose,
  ) {
    if ((payeeCompanyId == null) === (payeeEmployeeId == null)) {
      throw new BadRequestException(
        "La orden debe tener exactamente un destinatario: empresa o empleado",
      );
    }
    if (
      (purpose === CashPaymentPurpose.EMPLOYEE_ADVANCE ||
        purpose === CashPaymentPurpose.SALARY) &&
      payeeEmployeeId == null
    ) {
      throw new BadRequestException(
        "Los adelantos y sueldos sólo pueden pagarse a empleados",
      );
    }
  }

  private async requireExpenseCategory(code?: string) {
    if (!code) {
      throw new BadRequestException("La categoría del gasto es obligatoria");
    }
    const category = await this.prisma.cashExpenseCategory.findFirst({
      where: { code, isActive: true },
    });
    if (!category) throw new BadRequestException("Categoría de gasto inválida");
    return category;
  }

  private async requireCashBox(
    client: Prisma.TransactionClient | PrismaService,
    id: number,
  ) {
    const box = await client.cashBox.findFirst({
      where: { id, isActive: true, deletedAt: null },
    });
    if (!box) throw new NotFoundException("Caja no encontrada");
    return box;
  }

  private async requireOpenCashBox(
    client: Prisma.TransactionClient,
    id: number,
  ) {
    const box = await this.requireCashBox(client, id);
    if (box.status !== "OPEN") {
      throw new ConflictException("La caja está cerrada");
    }
    return box;
  }

  private async lockCashBoxes(tx: Prisma.TransactionClient, ids: number[]) {
    for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
      const rows = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM cash_boxes WHERE id = ${id} FOR UPDATE
      `;
      if (rows.length === 0) throw new NotFoundException("Caja no encontrada");
    }
  }

  private async lockPaymentOrder(tx: Prisma.TransactionClient, id: number) {
    const rows = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM payment_orders WHERE id = ${id} FOR UPDATE
    `;
    if (rows.length === 0) {
      throw new NotFoundException("Orden de pago no encontrada");
    }
  }

  private calculateAdvanceReconciliation(
    amount: Prisma.Decimal,
    renditions: Array<{
      status: CashRenditionStatus;
      totalAmount: Prisma.Decimal;
      returnedAmount: Prisma.Decimal;
    }>,
  ) {
    const approvedRenditions = renditions.filter(
      (rendition) => rendition.status === CashRenditionStatus.APPROVED,
    );
    const expensesAmount = approvedRenditions.reduce(
      (total, rendition) => total.plus(rendition.totalAmount),
      new Prisma.Decimal(0),
    );
    const returnedAmount = approvedRenditions.reduce(
      (total, rendition) => total.plus(rendition.returnedAmount),
      new Prisma.Decimal(0),
    );
    const reservedAmount = renditions
      .filter((rendition) => rendition.status === CashRenditionStatus.SUBMITTED)
      .reduce(
        (total, rendition) => total.plus(rendition.totalAmount),
        new Prisma.Decimal(0),
      );
    const reconciledAmount = expensesAmount.plus(returnedAmount);
    const remainingAmount = new Prisma.Decimal(amount).minus(reconciledAmount);
    const availableAmount = remainingAmount.minus(reservedAmount);
    if (availableAmount.isNegative()) {
      throw new ConflictException(
        "Los gastos y devoluciones comprometidos superan el importe del adelanto",
      );
    }
    return {
      advanceAmount: new Prisma.Decimal(amount),
      expensesAmount,
      returnedAmount,
      reconciledAmount,
      remainingAmount,
      reservedAmount,
      availableAmount,
    };
  }

  private async getAdvanceReconciliation(
    client: Prisma.TransactionClient | PrismaService,
    id: number,
  ) {
    const advance = await client.paymentOrder.findUnique({
      where: { id },
      select: {
        amount: true,
        renditions: {
          where: {
            status: {
              in: [CashRenditionStatus.APPROVED, CashRenditionStatus.SUBMITTED],
            },
          },
          select: { status: true, totalAmount: true, returnedAmount: true },
        },
      },
    });
    if (!advance) throw new NotFoundException("Orden de pago no encontrada");
    return this.calculateAdvanceReconciliation(
      advance.amount,
      advance.renditions,
    );
  }

  private async assertNoPendingEmployeeAdvances(
    tx: Prisma.TransactionClient,
    cashBoxId: number,
    companyId: number,
    employeeId: number,
  ) {
    const advances = await tx.paymentOrder.findMany({
      where: {
        cashBoxId,
        companyId,
        payeeEmployeeId: employeeId,
        purpose: CashPaymentPurpose.EMPLOYEE_ADVANCE,
        status: {
          in: [PaymentOrderStatus.PENDING, PaymentOrderStatus.PAID],
        },
      },
      select: { id: true },
      orderBy: { id: "asc" },
    });
    for (const advance of advances) {
      await this.lockPaymentOrder(tx, advance.id);
      const reconciliation = await this.getAdvanceReconciliation(tx, advance.id);
      if (reconciliation.remainingAmount.gt(0)) {
        throw new ConflictException(
          "Vinculá la rendición a un adelanto pendiente del empleado",
        );
      }
    }
  }

  private async calculateBalance(
    client: Prisma.TransactionClient | PrismaService,
    box: { id: number; initialBalance: Prisma.Decimal },
  ) {
    const groups = await client.cashMovement.groupBy({
      by: ["type"],
      where: { cashBoxId: box.id },
      _sum: { amount: true },
    });
    let balance = new Prisma.Decimal(box.initialBalance);
    for (const group of groups) {
      const amount = group._sum.amount ?? new Prisma.Decimal(0);
      switch (group.type) {
        case CashMovementType.INCOME:
        case CashMovementType.TRANSFER_IN:
        case CashMovementType.OPENING_BALANCE:
        case CashMovementType.ADJUSTMENT:
          balance = balance.plus(amount);
          break;
        case CashMovementType.EXPENSE:
        case CashMovementType.TRANSFER_OUT:
          balance = balance.minus(amount);
          break;
      }
    }
    return balance;
  }

  private async calculateBalances(
    client: Prisma.TransactionClient | PrismaService,
    boxes: Array<{ id: number; initialBalance: Prisma.Decimal }>,
  ) {
    const balances = new Map(
      boxes.map((box) => [box.id, new Prisma.Decimal(box.initialBalance)]),
    );
    if (boxes.length === 0) return balances;

    const groups = await client.cashMovement.groupBy({
      by: ["cashBoxId", "type"],
      where: { cashBoxId: { in: boxes.map((box) => box.id) } },
      _sum: { amount: true },
    });
    for (const group of groups) {
      const amount = group._sum.amount ?? new Prisma.Decimal(0);
      const current = balances.get(group.cashBoxId) ?? new Prisma.Decimal(0);
      const sign =
        group.type === CashMovementType.EXPENSE ||
        group.type === CashMovementType.TRANSFER_OUT
          ? -1
          : 1;
      balances.set(
        group.cashBoxId,
        sign < 0 ? current.minus(amount) : current.plus(amount),
      );
    }
    return balances;
  }

  private async issueMovementReceipt(
    tx: Prisma.TransactionClient,
    movementId: number,
  ) {
    const receiptNumber = `REC-${new Date().getFullYear()}-${String(movementId).padStart(8, "0")}`;
    const movement = await tx.cashMovement.update({
      where: { id: movementId },
      data: { receiptNumber },
    });
    const receiptSource = await tx.cashMovement.findUnique({
      where: { id: movementId },
      include: {
        cashBox: {
          select: {
            name: true,
            company: {
              select: { name: true, businessName: true, cuit: true },
            },
          },
        },
        createdBy: { select: { name: true, username: true } },
        approvedBy: { select: { name: true, username: true } },
        paymentOrder: {
          select: {
            payeeName: true,
            payeeDocument: true,
            payeeAddress: true,
            concept: true,
          },
        },
        renditionItem: {
          select: {
            rendition: {
              select: {
                employee: {
                  select: {
                    person: {
                      select: {
                        firstName: true,
                        lastName: true,
                        dni: true,
                        cuil: true,
                        address: {
                          select: {
                            street: true,
                            number: true,
                            floor: true,
                            apartment: true,
                            neighborhood: true,
                            city: { select: { name: true } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        renditionReturn: {
          select: {
            employee: {
              select: {
                person: {
                  select: {
                    firstName: true,
                    lastName: true,
                    dni: true,
                    cuil: true,
                    address: {
                      select: {
                        street: true,
                        number: true,
                        floor: true,
                        apartment: true,
                        neighborhood: true,
                        city: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        reversalOf: {
          select: {
            paymentOrder: {
              select: {
                payeeName: true,
                payeeDocument: true,
                payeeAddress: true,
                concept: true,
              },
            },
          },
        },
      },
    });
    if (!receiptSource) {
      throw new NotFoundException("No se encontró el movimiento para generar el recibo");
    }
    if (
      receiptSource.type !== CashMovementType.INCOME &&
      receiptSource.type !== CashMovementType.EXPENSE &&
      receiptSource.type !== CashMovementType.ADJUSTMENT
    ) {
      throw new ConflictException(
        "No se genera un recibo individual para movimientos de transferencia o apertura",
      );
    }

    const linkedOrder =
      receiptSource.paymentOrder ?? receiptSource.reversalOf?.paymentOrder;
    const employee =
      receiptSource.renditionReturn?.employee ??
      receiptSource.renditionItem?.rendition.employee;
    const employeeName = employee
      ? `${employee.person.lastName} ${employee.person.firstName}`
      : undefined;
    const companyName =
      receiptSource.cashBox.company.businessName ??
      receiptSource.cashBox.company.name;
    const counterpartyName =
      receiptSource.counterpartyName ??
      linkedOrder?.payeeName ??
      employeeName ??
      receiptSource.description ??
      "No especificado";
    const counterpartyDocument =
      receiptSource.counterpartyDocument ??
      linkedOrder?.payeeDocument ??
      employee?.person.cuil ??
      employee?.person.dni;
    const counterpartyAddress =
      receiptSource.counterpartyAddress ??
      linkedOrder?.payeeAddress ??
      (employee?.person.address
        ? this.formatReceiptAddress(employee.person.address)
        : undefined);
    const content = await this.receiptPdf.generate({
      receiptNumber,
      movementDate: receiptSource.movementDate,
      movementType: receiptSource.type,
      amount: receiptSource.amount.toFixed(2),
      cashBoxName: receiptSource.cashBox.name,
      companyName,
      companyDocument: receiptSource.cashBox.company.cuit,
      counterpartyName,
      counterpartyDocument,
      counterpartyAddress,
      description:
        receiptSource.description ??
        linkedOrder?.concept ??
        "Movimiento de caja",
      createdByName:
        receiptSource.createdBy?.name ??
        receiptSource.createdBy?.username ??
        "Usuario",
      approvedByName:
        receiptSource.approvedBy?.name ??
        receiptSource.approvedBy?.username ??
        "No requiere aprobación",
    });
    await tx.cashReceipt.create({
      data: {
        cashMovementId: movementId,
        receiptNumber,
        content: new Uint8Array(content),
        sha256: createHash("sha256").update(content).digest("hex"),
      },
    });
    return movement;
  }

  private formatReceiptAddress(
    address:
      | {
          street: string | null;
          number: string | null;
          floor: string | null;
          apartment: string | null;
          neighborhood: string | null;
          city: { name: string };
        }
      | null
      | undefined,
  ) {
    if (!address) return undefined;
    const street = [address.street, address.number].filter(Boolean).join(" ");
    const location = [
      street,
      address.floor ? `Piso ${address.floor}` : null,
      address.apartment ? `Depto. ${address.apartment}` : null,
      address.neighborhood,
      address.city.name,
    ].filter(Boolean);
    return location.length > 0 ? location.join(", ") : undefined;
  }
}
