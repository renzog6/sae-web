import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import {
  CashMovementType,
  CashPaymentPurpose,
  CashRenditionStatus,
  EmployeeStatus,
  PaymentOrderStatus,
  Role,
  Prisma,
} from "../../../generated/prisma/client";
import {
  recordTreasuryPayment,
  reverseTreasuryPayment,
} from "../employees/employee-accounts/employee-account.treasury";
import { PDFDocument } from "pdf-lib";
import {
  CashReceiptPdfService,
  type CashReceiptPdfInput,
} from "./cash-receipt-pdf.service";
import { CashMovementsExcelService } from "./cash-movements-excel.service";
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
import { ListPaymentOrdersQueryDto } from "./dto/list-payment-orders-query.dto";
import { assertOwnCompany } from "@common/utils/own-company";

const RECEIPT_PURPOSE_LABELS: Record<CashPaymentPurpose, string> = {
  EXPENSE: "Gasto",
  EMPLOYEE_ADVANCE: "Fondos a rendir",
  SALARY: "Sueldo",
  SALARY_ADVANCE: "Adelanto de sueldo",
  OTHER: "Otros",
};

const MOVEMENT_TYPE_LABELS: Record<CashMovementType, string> = {
  INCOME: "Ingreso",
  EXPENSE: "Egreso",
  TRANSFER_IN: "Transferencia recibida",
  TRANSFER_OUT: "Transferencia enviada",
  OPENING_BALANCE: "Saldo inicial",
  ADJUSTMENT: "Ajuste",
};

export interface TreasuryActor {
  id: number;
  /** Empresa por defecto del usuario (ya no es el control de acceso). */
  companyId: number;
  role: string;
  /**
   * Empresas del alcance (habilitadas ∩ activa) que carga
   * `CompanyScopeInterceptor`. Sin ellas, sólo `companyId`.
   */
  companyIds?: number[];
}

/** Empresas sobre las que el actor puede operar en este pedido. */
function actorCompanyIds(actor: TreasuryActor): number[] {
  return actor.companyIds ?? (actor.companyId != null ? [actor.companyId] : []);
}

@Injectable()
export class TreasuryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly receiptPdf: CashReceiptPdfService,
    private readonly movementsExcel: CashMovementsExcelService,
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
        userCompanies: { select: { companyId: true } },
      },
      orderBy: [{ companyId: "asc" }, { name: "asc" }],
    });
    // `companyIds`: empresa por defecto + habilitadas (UserCompany).
    return {
      data: data.map(({ userCompanies, ...user }) => ({
        ...user,
        companyIds: [
          ...new Set([user.companyId, ...userCompanies.map((c) => c.companyId)]),
        ],
      })),
    };
  }

  async findCashBoxes(actor: TreasuryActor) {
    const where: Prisma.CashBoxWhereInput = {
      isActive: true,
      deletedAt: null,
    };
    // Empresas habilitadas ∩ activa (lista vacía = sin resultados).
    where.companyId = { in: actorCompanyIds(actor) };
    if (actor.role !== Role.ADMIN) {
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
    await assertOwnCompany(this.prisma, dto.companyId);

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
          // Habilitado para la empresa de la caja (por defecto o adicional).
          OR: [
            { companyId: dto.companyId },
            { userCompanies: { some: { companyId: dto.companyId } } },
          ],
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
        receipt: { select: { receiptNumber: true } },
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

    const buffer = await this.receiptPdf.generate(
      await this.buildReceiptInput(this.prisma, movement.id, movement.receiptNumber),
    );
    return { buffer, receiptNumber: movement.receiptNumber };
  }

  /**
   * Planilla de movimientos de una caja entre dos fechas (inclusive), con el
   * saldo al inicio del período y el saldo corrido de cada movimiento.
   */
  async exportCashBoxMovements(
    cashBoxId: number,
    range: { from?: string; to?: string },
    actor: TreasuryActor,
  ) {
    const box = await this.requireAccessibleCashBox(this.prisma, cashBoxId, actor);
    const from = range.from ? new Date(`${range.from}T00:00:00.000Z`) : null;
    const to = range.to ? new Date(`${range.to}T00:00:00.000Z`) : null;
    if (from && to && from > to) {
      throw new BadRequestException("La fecha desde no puede ser posterior a la fecha hasta");
    }
    const toExclusive = to ? new Date(to.getTime() + 24 * 60 * 60 * 1000) : null;

    const [company, user, before, movements] = await Promise.all([
      this.prisma.company.findUnique({
        where: { id: box.companyId },
        select: { name: true, businessName: true },
      }),
      this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { name: true, username: true },
      }),
      from
        ? this.prisma.cashMovement.groupBy({
            by: ["type"],
            where: { cashBoxId, movementDate: { lt: from } },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
      this.prisma.cashMovement.findMany({
        where: {
          cashBoxId,
          movementDate: {
            ...(from ? { gte: from } : {}),
            ...(toExclusive ? { lt: toExclusive } : {}),
          },
        },
        include: {
          expenseCategory: { select: { name: true } },
          createdBy: { select: { username: true } },
          reversals: { select: { id: true } },
          paymentOrder: { select: { number: true, purpose: true } },
          cashTransfer: { select: { number: true } },
        },
        orderBy: [{ movementDate: "asc" }, { id: "asc" }],
      }),
    ]);

    const signed = (type: CashMovementType, amount: Prisma.Decimal) =>
      type === CashMovementType.EXPENSE || type === CashMovementType.TRANSFER_OUT
        ? amount.negated()
        : amount;
    let balance = new Prisma.Decimal(box.initialBalance);
    for (const group of before) {
      balance = balance.plus(signed(group.type, group._sum.amount ?? new Prisma.Decimal(0)));
    }
    const openingBalance = balance.toNumber();

    const rows = movements.map((m) => {
      const amount = signed(m.type, m.amount);
      balance = balance.plus(amount);
      const purpose = m.purpose ?? m.paymentOrder?.purpose;
      return {
        date: m.movementDate,
        type: MOVEMENT_TYPE_LABELS[m.type],
        number: m.receiptNumber ?? m.cashTransfer?.number ?? m.paymentOrder?.number ?? null,
        counterparty: m.counterpartyName,
        counterpartyDocument: m.counterpartyDocument,
        description: m.description,
        category:
          m.expenseCategory?.name ??
          (purpose && purpose !== CashPaymentPurpose.EXPENSE
            ? RECEIPT_PURPOSE_LABELS[purpose]
            : null),
        createdBy: m.createdBy?.username ?? null,
        amount: amount.toNumber(),
        balance: balance.toNumber(),
        status: m.reversals.length ? "Reversado" : m.reversalOfId ? "Reversa" : null,
      };
    });

    const buffer = await this.movementsExcel.build({
      cashBoxName: box.name,
      companyName: company?.businessName ?? company?.name ?? "",
      from,
      to,
      openingBalance,
      rows,
      generatedBy: user?.name ?? user?.username ?? "Usuario",
    });
    const slug = box.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    const period = [range.from, range.to].filter(Boolean).join("_a_") || "completo";
    return { buffer, fileName: `movimientos-${slug || "caja"}-${period}.xlsx` };
  }

  /**
   * Une en un solo PDF los recibos de varios movimientos, en orden de fecha.
   * Verifica el acceso a la caja de cada uno.
   */
  async findMovementReceipts(movementIds: number[], actor: TreasuryActor) {
    const ids = [...new Set(movementIds)];
    const movements = await this.prisma.cashMovement.findMany({
      where: { id: { in: ids } },
      include: {
        cashBox: { select: { companyId: true, responsibleUserId: true } },
        receipt: { select: { receiptNumber: true } },
      },
      orderBy: [{ movementDate: "asc" }, { id: "asc" }],
    });
    if (movements.length !== ids.length) {
      throw new NotFoundException("Algún movimiento no existe");
    }
    const merged = await PDFDocument.create();
    const numbers: string[] = [];
    for (const movement of movements) {
      this.assertCashBoxAccess(movement.cashBox, actor);
      if (!movement.receipt || !movement.receiptNumber) {
        throw new NotFoundException(
          `El movimiento ${movement.id} no tiene recibo (las transferencias no emiten recibo)`,
        );
      }
      const content = await this.receiptPdf.generate(
        await this.buildReceiptInput(this.prisma, movement.id, movement.receiptNumber),
      );
      const source = await PDFDocument.load(content);
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
      numbers.push(movement.receiptNumber);
    }
    merged.setTitle(`Recibos de caja (${numbers.length})`);
    merged.setSubject(numbers.join(", "));
    merged.setCreator("SAE - Tesorería");
    const buffer = Buffer.from(await merged.save());
    const fileName =
      numbers.length === 1 ? `${numbers[0]}.pdf` : `recibos-${numbers.length}.pdf`;
    return { buffer, fileName };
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
      const category = await this.requireExpenseCategory(dto.expenseCategoryCode);
      if (category.code === "OTHER" && !dto.description?.trim()) {
        throw new BadRequestException(
          "Un gasto de la categoría «Otros» requiere un concepto",
        );
      }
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

  async findTransfers(actor?: TreasuryActor) {
    const data = await this.prisma.cashTransfer.findMany({
      where: actor
        ? {
            OR: [
              { sourceCashBox: { companyId: { in: actorCompanyIds(actor) } } },
              { destinationCashBox: { companyId: { in: actorCompanyIds(actor) } } },
            ],
          }
        : undefined,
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
    return this.prisma.$transaction(
      async (tx) => ({ data: await this.issuePaymentOrder(tx, dto, actor) }),
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  /**
   * Emite una orden PENDING dentro de una transacción ajena. La liquidación de
   * sueldos la usa para generar todas las órdenes de efectivo juntas
   * (`payrollLineId`).
   */
  async issuePaymentOrder(
    tx: Prisma.TransactionClient,
    dto: CreatePaymentOrderDto,
    actor: TreasuryActor,
    options: { payrollLineId?: number } = {},
  ) {
    const amount = new Prisma.Decimal(dto.amount);
    if (!amount.gt(0)) throw new BadRequestException("El importe debe ser positivo");
    this.validatePayee(dto.payeeCompanyId, dto.payeeEmployeeId, dto.purpose);

    await this.lockCashBoxes(tx, [dto.cashBoxId]);
    const box = await this.requireOpenCashBox(tx, dto.cashBoxId);
    if (box.companyId !== dto.companyId) {
      throw new BadRequestException(
        "La caja y la orden de pago deben pertenecer a la misma empresa",
      );
    }

    const company = await tx.company.findFirst({
      where: { id: dto.companyId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!company) throw new NotFoundException("Empresa emisora no encontrada");
    await assertOwnCompany(tx, dto.companyId);

    let payeeName: string;
    let payeeDocument: string | undefined;
    let payeeAddress: string | undefined;
    if (dto.payeeCompanyId != null) {
      const payee = await tx.company.findFirst({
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
      // Un sueldo se puede pagar a un empleado dado de baja (liquidación final).
      const employee = await tx.employee.findFirst({
        where: {
          id: dto.payeeEmployeeId,
          companyId: dto.companyId,
          status:
            dto.purpose === CashPaymentPurpose.SALARY
              ? { in: [EmployeeStatus.ACTIVE, EmployeeStatus.TERMINATED] }
              : EmployeeStatus.ACTIVE,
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
          dto.purpose === CashPaymentPurpose.SALARY
            ? "El empleado destinatario debe pertenecer a la empresa emisora"
            : "El empleado destinatario debe estar activo y pertenecer a la empresa emisora",
        );
      }
      payeeName = `${employee.person.lastName} ${employee.person.firstName}`;
      payeeDocument = employee.person.cuil ?? employee.person.dni ?? undefined;
      payeeAddress = this.formatReceiptAddress(employee.person.address);
    }

    if (dto.purpose === CashPaymentPurpose.EXPENSE) {
      await this.requireExpenseCategory(dto.expenseCategoryCode, tx);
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
      payrollLineId: options.payrollLineId,
    };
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
    return tx.paymentOrder.create({ data });
  }

  /** Anula una orden pendiente: no movió dinero, así que no deja rastro en caja. */
  async cancelPaymentOrder(id: number, dto: ReverseCashMovementDto, actor: TreasuryActor) {
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException("Indicá el motivo");
    return this.prisma.$transaction(async (tx) => {
      await this.lockPaymentOrder(tx, id);
      const order = await tx.paymentOrder.findUniqueOrThrow({ where: { id } });
      if (order.status !== PaymentOrderStatus.PENDING) {
        throw new ConflictException("Sólo se anulan órdenes pendientes de pago");
      }
      const updated = await tx.paymentOrder.update({
        where: { id },
        data: {
          status: PaymentOrderStatus.CANCELLED,
          reversedById: actor.id,
          reversedAt: new Date(),
          reversalReason: reason.slice(0, 191),
        },
      });
      return { data: updated };
    });
  }

  async findPaymentOrders(
    query: ListPaymentOrdersQueryDto = {},
    actor?: TreasuryActor,
  ) {
    const orders = await this.prisma.paymentOrder.findMany({
      where: {
        // Con una liquidación pedida (por id) no se filtra por empresa.
        ...(actor && !query.payrollRunId
          ? { companyId: { in: actorCompanyIds(actor) } }
          : {}),
        ...(query.purpose ? { purpose: query.purpose } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.payeeEmployeeId ? { payeeEmployeeId: query.payeeEmployeeId } : {}),
        ...(query.payrollRunId ? { payrollLine: { runId: query.payrollRunId } } : {}),
      },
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
      // Sueldo o adelanto de sueldo: débito en la cuenta corriente del empleado.
      await recordTreasuryPayment(tx, order, actor.id);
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
      await reverseTreasuryPayment(tx, order, dto.reason.trim(), actor.id);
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
      where: {
        cashBox: {
          is: {
            companyId: { in: actorCompanyIds(actor) },
            ...(actor.role === Role.ADMIN
              ? {}
              : { responsibleUserId: actor.id }),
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
          `No se puede cerrar la caja: hay ${pendingRenditions === 1 ? "una rendición" : `${pendingRenditions} rendiciones`} en borrador o presentada${pendingRenditions === 1 ? "" : "s"}. Aprobala${pendingRenditions === 1 ? "" : "s"} o rechazala${pendingRenditions === 1 ? "" : "s"} en Rendiciones.`,
        );
      }
      const pendingPaymentOrders = await tx.paymentOrder.findMany({
        where: { cashBoxId: id, status: PaymentOrderStatus.PENDING },
        select: { payeeName: true, amount: true },
        orderBy: { id: "asc" },
      });
      if (pendingPaymentOrders.length > 0) {
        const detail = pendingPaymentOrders
          .map((order) => `${order.payeeName ?? "Sin destinatario"} ${this.formatPesos(order.amount)}`)
          .join(", ");
        throw new ConflictException(
          `No se puede cerrar la caja: hay órdenes de pago pendientes (${detail}). Pagalas o anulalas en Pagos.`,
        );
      }
      const advances = await tx.paymentOrder.findMany({
        where: {
          cashBoxId: id,
          status: PaymentOrderStatus.PAID,
          purpose: CashPaymentPurpose.EMPLOYEE_ADVANCE,
        },
        select: { id: true, payeeName: true },
        orderBy: { id: "asc" },
      });
      const unreconciled: string[] = [];
      for (const advance of advances) {
        await this.lockPaymentOrder(tx, advance.id);
        const reconciliation = await this.getAdvanceReconciliation(
          tx,
          advance.id,
        );
        if (reconciliation.remainingAmount.gt(0)) {
          unreconciled.push(
            `${advance.payeeName ?? "Sin destinatario"} ${this.formatPesos(reconciliation.remainingAmount)}`,
          );
        }
      }
      if (unreconciled.length > 0) {
        throw new ConflictException(
          `No se puede cerrar la caja: hay adelantos sin rendir (${unreconciled.join(", ")}). Registrá la rendición de los gastos o la devolución del saldo en Rendiciones.`,
        );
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
        !actorCompanyIds(actor).includes(box.companyId) ||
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
        purpose === CashPaymentPurpose.SALARY ||
        purpose === CashPaymentPurpose.SALARY_ADVANCE) &&
      payeeEmployeeId == null
    ) {
      throw new BadRequestException(
        "Los adelantos y sueldos sólo pueden pagarse a empleados",
      );
    }
  }

  private async requireExpenseCategory(
    code?: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    if (!code) {
      throw new BadRequestException("La categoría del gasto es obligatoria");
    }
    const category = await client.cashExpenseCategory.findFirst({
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
    const source = await tx.cashMovement.findUnique({
      where: { id: movementId },
      select: { type: true },
    });
    if (!source) {
      throw new NotFoundException("No se encontró el movimiento para generar el recibo");
    }
    if (
      source.type !== CashMovementType.INCOME &&
      source.type !== CashMovementType.EXPENSE &&
      source.type !== CashMovementType.ADJUSTMENT
    ) {
      throw new ConflictException(
        "No se genera un recibo individual para movimientos de transferencia o apertura",
      );
    }
    // Sólo se reserva el número; el PDF se arma con la plantilla al pedirlo
    await tx.cashReceipt.create({
      data: { cashMovementId: movementId, receiptNumber },
    });
    return movement;
  }

  /**
   * Datos que lleva el recibo de un movimiento. Se leen cada vez que se pide
   * el PDF, que se arma completando `assets/template_recibo_caja.pdf`.
   */
  private async buildReceiptInput(
    client: Prisma.TransactionClient | PrismaService,
    movementId: number,
    receiptNumber: string,
  ): Promise<CashReceiptPdfInput> {
    const receiptSource = await client.cashMovement.findUnique({
      where: { id: movementId },
      include: {
        cashBox: {
          select: { company: { select: { name: true, businessName: true } } },
        },
        expenseCategory: { select: { name: true } },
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
    return {
      receiptNumber,
      movementDate: receiptSource.movementDate,
      movementType: receiptSource.type,
      amount: receiptSource.amount.toFixed(2),
      companyName,
      counterpartyName,
      counterpartyDocument,
      counterpartyAddress,
      description:
        receiptSource.description ??
        linkedOrder?.concept ??
        "Movimiento de caja",
      categoryName:
        receiptSource.expenseCategory?.name ??
        (receiptSource.purpose
          ? RECEIPT_PURPOSE_LABELS[receiptSource.purpose]
          : null),
    };
  }

  private formatPesos(value: Prisma.Decimal | number | string) {
    return `$ ${new Intl.NumberFormat("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value))}`;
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
