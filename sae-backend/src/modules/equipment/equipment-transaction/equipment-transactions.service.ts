// filepath: sae-backend/src/modules/equipment/equipment-transaction/equipment-transactions.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import {
  BaseService,
  sortField,
  sortFields,
  type SortableFields,
} from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import { CreateEquipmentTransactionDto } from "./dto/create-equipment-transaction.dto";
import { UpdateEquipmentTransactionDto } from "./dto/update-equipment-transaction.dto";
import { EquipmentTransactionQueryDto } from "./dto/equipment-transaction-query.dto";
import {
  EquipmentStatus,
  EquipmentTransactionType,
  Currency,
} from "../../../../generated/prisma/client";
import { EquipmentTransaction } from "./entity/equipment-transaction.entity";
import { EquipmentTransactionsExcelService } from "./equipment-transactions-excel.service";
import {
  accessibleCompanyIds,
  type AuthenticatedUser,
} from "../../../server-files/services/server-files.service";
import type { Prisma } from "../../../../generated/prisma/client";

/** Relaciones que acompañan a cada transacción: equipo con tipo y modelo, y empresa. */
const TRANSACTION_INCLUDE = {
  equipment: {
    include: {
      type: { select: { id: true, name: true } },
      model: {
        select: {
          id: true,
          name: true,
          brand: { select: { id: true, name: true } },
        },
      },
    },
  },
  company: true,
} as const;

/** Prisma devuelve los Decimal como objetos: los pasa a número. */
function toPlainTransaction<T extends {
  amount: unknown;
  exchangeRate: unknown;
  amountARS: unknown;
}>(tx: T) {
  return {
    ...tx,
    amount: Number(tx.amount),
    exchangeRate: tx.exchangeRate == null ? null : Number(tx.exchangeRate),
    amountARS: tx.amountARS == null ? null : Number(tx.amountARS),
  };
}

/**
 * Tipo de cambio e importe en pesos: en ARS el tipo de cambio es 1; en otra
 * moneda es obligatorio. El importe en pesos se redondea a centavos, como la
 * columna Decimal(15, 2).
 */
function resolveAmounts(amount: number, currency: string, exchangeRate?: number | null) {
  const isARS = currency === "ARS";
  if (!isARS && !exchangeRate) {
    throw new BadRequestException(
      "Indicá el tipo de cambio para una operación en moneda extranjera"
    );
  }
  const rate = isARS ? 1 : exchangeRate!;
  return { exchangeRate: rate, amountARS: Math.round(amount * rate * 100) / 100 };
}

/** `SELECT … FOR UPDATE` sobre el equipo, dentro de una transacción interactiva. */
async function lockEquipment(
  tx: Pick<PrismaService, "$queryRaw">,
  equipmentId: number
) {
  await tx.$queryRaw`SELECT id FROM equipment WHERE id = ${equipmentId} FOR UPDATE`;
}

const TYPE_LABEL: Record<EquipmentTransactionType, string> = {
  PURCHASE: "Compra",
  SALE: "Venta",
};

/** Categoría de documento del equipo que respalda cada tipo de operación. */
const INVOICE_CATEGORY = {
  PURCHASE: "PURCHASE_INVOICE",
  SALE: "SALE_INVOICE",
} as const satisfies Record<EquipmentTransactionType, string>;

@Injectable()
export class EquipmentTransactionsService extends BaseService<EquipmentTransaction> {
  protected override allowDelete = false;

  constructor(
    protected prisma: PrismaService,
    private readonly excel: EquipmentTransactionsExcelService
  ) {
    super(prisma);
  }

  /** Campos aceptados en `sortBy` (lista blanca). */
  protected override getSortableFields(): SortableFields {
    return {
      ...sortFields("transactionDate", "type", "amount", "amountARS", "createdAt"),
      equipment: sortField("equipment.internalCode"),
      company: sortField("company.name"),
    };
  }

  protected getModel() {
    return this.prisma.equipmentTransaction;
  }

  protected buildSearchConditions(q: string) {
    return [{ observation: { contains: q } }];
  }

  protected override getDefaultOrderBy() {
    return { transactionDate: "desc" };
  }

  override async findAll(
    query: EquipmentTransactionQueryDto = new EquipmentTransactionQueryDto(),
    user?: AuthenticatedUser,
    companyFilter: Record<string, unknown> = {}
  ): Promise<BaseResponseDto<any>> {
    const { type } = query;
    const additionalWhere: any = {};
    if (type) {
      additionalWhere.type = type;
    }
    // Titular actual del equipo (no la contraparte), según el alcance.
    if (Object.keys(companyFilter).length) {
      additionalWhere.equipment = companyFilter;
    }

    const result = await super.findAll(query, additionalWhere, TRANSACTION_INCLUDE);
    result.data = await this.withInvoices(
      result.data.map((tx: any) => toPlainTransaction(tx)),
      user
    );
    return result;
  }

  /**
   * Planilla con todas las operaciones que muestra el listado: mismo filtro
   * de tipo, búsqueda y orden, sin paginar.
   */
  async exportExcel(
    query: EquipmentTransactionQueryDto,
    companyFilter: Record<string, unknown> = {}
  ) {
    const { type } = query;
    const result = await super.findAll(
      { ...query, page: 1, limit: 0 } as EquipmentTransactionQueryDto,
      {
        ...(type ? { type } : {}),
        ...(Object.keys(companyFilter).length
          ? { equipment: companyFilter }
          : {}),
      },
      TRANSACTION_INCLUDE
    );
    const transactions = result.data as unknown as Prisma.EquipmentTransactionGetPayload<{
      include: typeof TRANSACTION_INCLUDE;
    }>[];

    const filters: string[] = [];
    if (type) filters.push(`Operación: ${TYPE_LABEL[type]}`);
    if (query.q?.trim()) filters.push(`Búsqueda: «${query.q.trim()}»`);

    const buffer = await this.excel.build({
      filters,
      rows: transactions.map((t) => ({
        date: t.transactionDate,
        type: t.type,
        equipmentType: t.equipment?.type?.name ?? null,
        brand: t.equipment?.model?.brand?.name ?? null,
        model: t.equipment?.model?.name ?? null,
        year: t.equipment?.year ?? null,
        licensePlate: t.equipment?.licensePlate ?? null,
        internalCode: t.equipment?.internalCode ?? null,
        company: t.company?.name ?? null,
        companyCuit: t.company?.cuit ?? null,
        currency: t.currency,
        amount: Number(t.amount),
        exchangeRate: t.exchangeRate == null ? null : Number(t.exchangeRate),
        amountARS: t.amountARS == null ? null : Number(t.amountARS),
        observation: t.observation,
      })),
    });
    const today = new Date().toISOString().slice(0, 10);
    const suffix = type === "PURCHASE" ? "-compras" : type === "SALE" ? "-ventas" : "";
    return { buffer, fileName: `transacciones-equipos${suffix}-${today}.xlsx` };
  }

  async create(createEquipmentTransactionDto: CreateEquipmentTransactionDto) {
    const transaction = await this.prisma.$transaction(async (tx) => {
      // Bloquea el equipo: dos operaciones simultáneas sobre él se serializan.
      await lockEquipment(tx, createEquipmentTransactionDto.equipmentId);
      const equipment = await tx.equipment.findUnique({
        where: { id: createEquipmentTransactionDto.equipmentId },
      });

      if (!equipment) {
        throw new NotFoundException("Equipo no encontrado");
      }

      // Un equipo tiene a lo sumo una compra y una venta, en cualquier orden:
      // la compra de un equipo que ya está en uso o ya se vendió se puede
      // cargar después.
      const isSale = createEquipmentTransactionDto.type === "SALE";
      const sameType = await tx.equipmentTransaction.findFirst({
        where: {
          equipmentId: equipment.id,
          type: createEquipmentTransactionDto.type as EquipmentTransactionType,
        },
        select: { id: true },
      });
      if (sameType) {
        throw new BadRequestException(
          isSale
            ? "El equipo ya tiene una venta registrada"
            : "El equipo ya tiene una compra registrada"
        );
      }
      const hasSale =
        !isSale &&
        (await tx.equipmentTransaction.count({
          where: { equipmentId: equipment.id, type: "SALE" },
        })) > 0;

      const { exchangeRate, amountARS } = resolveAmounts(
        createEquipmentTransactionDto.amount,
        createEquipmentTransactionDto.currency,
        createEquipmentTransactionDto.exchangeRate
      );

      // Crear transacción
      const transaction = await tx.equipmentTransaction.create({
        data: {
          equipmentId: createEquipmentTransactionDto.equipmentId,
          companyId: createEquipmentTransactionDto.companyId,
          type: createEquipmentTransactionDto.type as EquipmentTransactionType,
          transactionDate: new Date(createEquipmentTransactionDto.date),
          amount: createEquipmentTransactionDto.amount,
          currency: createEquipmentTransactionDto.currency as Currency,
          exchangeRate,
          amountARS: amountARS,
          observation: createEquipmentTransactionDto.observation,
          // Para restituir el equipo si se borra la operación.
          previousStatus: equipment.status,
          previousIsActive: equipment.isActive,
        },
        include: TRANSACTION_INCLUDE,
      });

      // Actualizar estado del equipo
      if (createEquipmentTransactionDto.type === "SALE") {
        await tx.equipment.update({
          where: { id: equipment.id },
          data: {
            status: "SOLD",
            isActive: false,
          },
        });
      }

      // Una compra cargada después de la venta no reactiva el equipo.
      if (createEquipmentTransactionDto.type === "PURCHASE" && !hasSale) {
        await tx.equipment.update({
          where: { id: equipment.id },
          data: {
            status: "ACTIVE",
            isActive: true,
          },
        });
      }

      // Crear historial
      await tx.historyLog.create({
        data: {
          title:
            createEquipmentTransactionDto.type === "SALE"
              ? "Venta del equipo"
              : "Compra del equipo",
          type: "EQUIPMENT_MAINTENANCE",
          equipmentId: equipment.id,
          description: createEquipmentTransactionDto.observation,
          metadata: {
            amount: createEquipmentTransactionDto.amount,
            currency: createEquipmentTransactionDto.currency,
            exchangeRate,
          },
        },
      });

      return transaction;
    });

    return {
      data: toPlainTransaction(transaction) as unknown as EquipmentTransaction,
    };
  }

  /**
   * Una operación con su equipo, empresa y facturas. `canDelete` indica si es
   * la última operación del equipo (la única que se puede borrar).
   */
  async findOneDetailed(id: number, user?: AuthenticatedUser) {
    const transaction = await this.prisma.equipmentTransaction.findUnique({
      where: { id },
      include: TRANSACTION_INCLUDE,
    });
    if (!transaction) {
      throw new NotFoundException("Transacción no encontrada");
    }
    const last = await this.prisma.equipmentTransaction.findFirst({
      where: { equipmentId: transaction.equipmentId },
      orderBy: { id: "desc" },
      select: { id: true },
    });
    const [withInvoices] = await this.withInvoices(
      [toPlainTransaction(transaction)],
      user
    );
    return { data: { ...withInvoices, canDelete: last?.id === transaction.id } };
  }

  /**
   * Corrige fecha, empresa, importe, moneda, tipo de cambio u observación.
   * Recalcula el importe en pesos y deja constancia en el historial.
   */
  override async update(id: number | string, dto: UpdateEquipmentTransactionDto) {
    const transactionId = Number(id);
    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.equipmentTransaction.findUnique({
        where: { id: transactionId },
      });
      if (!current) {
        throw new NotFoundException("Transacción no encontrada");
      }

      const amount = dto.amount ?? Number(current.amount);
      const currency = dto.currency ?? current.currency;
      // Si cambia la moneda sin TC nuevo, el anterior no vale (salvo en ARS).
      const exchangeRate =
        dto.exchangeRate ??
        (dto.currency && dto.currency !== current.currency
          ? undefined
          : Number(current.exchangeRate ?? 0) || undefined);
      const amounts = resolveAmounts(amount, currency, exchangeRate);

      const result = await tx.equipmentTransaction.update({
        where: { id: transactionId },
        data: {
          companyId: dto.companyId,
          transactionDate: dto.date ? new Date(dto.date) : undefined,
          amount,
          currency: currency as Currency,
          exchangeRate: amounts.exchangeRate,
          amountARS: amounts.amountARS,
          observation: dto.observation,
        },
        include: TRANSACTION_INCLUDE,
      });

      await tx.historyLog.create({
        data: {
          title: `${TYPE_LABEL[current.type]} del equipo corregida`,
          type: "EQUIPMENT_MAINTENANCE",
          equipmentId: current.equipmentId,
          description: dto.observation ?? current.observation,
          metadata: {
            transactionId,
            amount,
            currency,
            exchangeRate: amounts.exchangeRate,
          },
        },
      });

      return result;
    });

    return {
      data: toPlainTransaction(updated) as unknown as EquipmentTransaction,
    };
  }

  /**
   * Borra la última operación del equipo y le devuelve el estado que tenía
   * antes de ella. Las anteriores no se borran: el estado del equipo
   * depende de la secuencia.
   */
  override async remove(id: number | string) {
    const transactionId = Number(id);
    await this.prisma.$transaction(async (tx) => {
      const transaction = await tx.equipmentTransaction.findUnique({
        where: { id: transactionId },
      });
      if (!transaction) {
        throw new NotFoundException("Transacción no encontrada");
      }

      await lockEquipment(tx, transaction.equipmentId);
      const last = await tx.equipmentTransaction.findFirst({
        where: { equipmentId: transaction.equipmentId },
        orderBy: { id: "desc" },
        select: { id: true },
      });
      if (last?.id !== transaction.id) {
        throw new ConflictException(
          "Sólo se puede borrar la última compra o venta del equipo"
        );
      }

      // Estado a restituir: el guardado al registrarla; en operaciones
      // anteriores a ese dato, el que deja la operación previa, o uno neutro.
      const previous = await tx.equipmentTransaction.findFirst({
        where: { equipmentId: transaction.equipmentId, id: { not: transaction.id } },
        orderBy: { id: "desc" },
        select: { type: true },
      });
      let status: EquipmentStatus;
      let isActive: boolean;
      if (transaction.previousStatus) {
        status = transaction.previousStatus;
        isActive = transaction.previousIsActive ?? status !== "SOLD";
      } else if (previous) {
        status = previous.type === "SALE" ? "SOLD" : "ACTIVE";
        isActive = previous.type !== "SALE";
      } else {
        status = transaction.type === "SALE" ? "ACTIVE" : "INACTIVE";
        isActive = true;
      }

      await tx.equipmentTransaction.delete({ where: { id: transaction.id } });
      await tx.equipment.update({
        where: { id: transaction.equipmentId },
        data: { status, isActive },
      });
      await tx.historyLog.create({
        data: {
          title: `${TYPE_LABEL[transaction.type]} del equipo anulada`,
          type: "EQUIPMENT_MAINTENANCE",
          equipmentId: transaction.equipmentId,
          description: transaction.observation,
          metadata: {
            transactionId: transaction.id,
            amount: Number(transaction.amount),
            currency: transaction.currency,
            restoredStatus: status,
          },
        },
      });
    });

    return { message: "Transacción borrada" };
  }

  async findByEquipment(equipmentId: number, user?: AuthenticatedUser) {
    const transactions = await this.prisma.equipmentTransaction.findMany({
      where: { equipmentId },
      include: TRANSACTION_INCLUDE,
      orderBy: { transactionDate: "desc" },
    });
    return {
      data: await this.withInvoices(
        transactions.map((tx) => toPlainTransaction(tx)),
        user
      ),
    };
  }

  /**
   * Agrega a cada operación las facturas cargadas en los documentos del
   * equipo: de compra para una compra y de venta para una venta. Mismo
   * alcance que los documentos: ADMIN ve todas; el resto, las de los equipos
   * de sus empresas habilitadas (y la activa, si hay una).
   */
  private async withInvoices<
    T extends { equipmentId: number; type: EquipmentTransactionType },
  >(transactions: T[], user?: AuthenticatedUser) {
    const equipmentIds = [...new Set(transactions.map((t) => t.equipmentId))];
    if (equipmentIds.length === 0) return [];

    const where: Prisma.ServerFileWhereInput = {
      equipmentId: { in: equipmentIds },
      category: { in: Object.values(INVOICE_CATEGORY) },
      isActive: true,
      deletedAt: null,
    };
    const canSeeAll = user?.role === "ADMIN";
    if (!canSeeAll) {
      // Empresas del alcance (habilitadas ∩ activa); lista vacía = sin facturas.
      const companyIds = user ? accessibleCompanyIds(user) : [];
      if (companyIds.length === 0) {
        return transactions.map((t) => ({ ...t, invoices: [] }));
      }
      where.equipment = { companyId: { in: companyIds } };
    }

    const files = await this.prisma.serverFile.findMany({
      where,
      select: {
        id: true,
        filename: true,
        mimetype: true,
        documentDate: true,
        equipmentId: true,
        category: true,
      },
      orderBy: [{ documentDate: "desc" }, { uploadedAt: "desc" }],
    });

    return transactions.map((t) => ({
      ...t,
      invoices: files
        .filter(
          (f) =>
            f.equipmentId === t.equipmentId &&
            f.category === INVOICE_CATEGORY[t.type]
        )
        .map(({ id, filename, mimetype, documentDate }) => ({
          id,
          filename,
          mimetype,
          documentDate,
        })),
    }));
  }
}
