// filepath: sae-backend/src/reports/mappers/equipment/equipment-list.mapper.ts
import { InternalServerErrorException } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import {
  Currency,
  EquipmentStatus,
  EquipmentTransactionType,
  FuelType,
} from "../../../../generated/prisma/client";
import { mapEquipmentStatus } from "../utils/status.util";

/** Estados que cuentan como "de baja": no salen en el alcance "active". */
const RETIRED_STATUSES: EquipmentStatus[] = [
  EquipmentStatus.RETIRED,
  EquipmentStatus.SOLD,
];

const STATUS_LABELS: Record<EquipmentStatus, string> = {
  ACTIVE: "Activo",
  INACTIVE: "Inactivo",
  MAINTENANCE: "En mantenimiento",
  RETIRED: "Retirado",
  SOLD: "Vendido",
};

const FUEL_LABELS: Record<FuelType, string> = {
  DIESEL: "Diésel",
  GASOLINE: "Nafta",
  ELECTRIC: "Eléctrico",
  HYBRID: "Híbrido",
  LPG: "GLP",
  CNG: "GNC",
  NONE: "",
};

const CURRENCY_LABELS: Record<Currency, string> = {
  ARS: "Pesos",
  USD: "Dólares",
  EUR: "Euros",
};

type TransactionRow = {
  type: EquipmentTransactionType;
  transactionDate: Date;
  amount: unknown;
  currency: Currency;
  exchangeRate: unknown;
  amountARS: unknown;
  company: { name: string } | null;
};

/** Columnas de una operación (compra o venta) con el prefijo dado. */
function mapTransaction(prefix: "purchase" | "sale", tx?: TransactionRow) {
  if (!tx) {
    return {
      [`${prefix}Date`]: null,
      [`${prefix}Currency`]: "",
      [`${prefix}Amount`]: null,
      [`${prefix}ExchangeRate`]: null,
      [`${prefix}AmountARS`]: null,
      [`${prefix}Company`]: "",
    };
  }
  const amount = Number(tx.amount);
  const rate =
    tx.currency === Currency.ARS
      ? 1
      : tx.exchangeRate != null
        ? Number(tx.exchangeRate)
        : null;
  const amountARS =
    tx.amountARS != null
      ? Number(tx.amountARS)
      : rate != null
        ? Math.round(amount * rate * 100) / 100
        : null;
  return {
    [`${prefix}Date`]: tx.transactionDate,
    [`${prefix}Currency`]: CURRENCY_LABELS[tx.currency] ?? tx.currency,
    [`${prefix}Amount`]: amount,
    [`${prefix}ExchangeRate`]: rate,
    [`${prefix}AmountARS`]: amountARS,
    [`${prefix}Company`]: tx.company?.name ?? "",
  };
}

/**
 * Datos del listado de equipos para reportes.
 * Filtros: scope ("active" por defecto: excluye retirados y vendidos; "all":
 * todos), status, categoryId, typeId y companyIds (lo fija el servidor).
 * Incluye la última compra y la última venta registradas de cada equipo.
 */
@Injectable()
export class EquipmentListMapper {
  constructor(private readonly prisma: PrismaService) {}
  async map(filters: Record<string, any>): Promise<any[]> {
    try {
      const { scope, status, categoryId, typeId, companyIds } = filters;

      const whereClause: any = { deletedAt: null };
      if (status) {
        whereClause.status = mapEquipmentStatus(status);
      } else if (scope !== "all") {
        whereClause.status = { notIn: RETIRED_STATUSES };
      }
      if (categoryId) whereClause.categoryId = parseInt(categoryId);
      if (typeId) whereClause.typeId = parseInt(typeId);
      // Titular actual en las empresas del alcance (lo fija el servidor;
      // ausente = ADMIN con "Todas": sin filtro).
      if (Array.isArray(companyIds)) {
        whereClause.companyId = { in: companyIds.map(Number) };
      }

      const equipment = await this.prisma.equipment.findMany({
        where: whereClause,
        include: {
          category: true,
          type: true,
          company: { select: { name: true } },
          model: {
            include: {
              brand: true,
            },
          },
          version: { select: { name: true } },
          equipmentTransactions: {
            orderBy: [{ transactionDate: "desc" }, { id: "desc" }],
            include: { company: { select: { name: true } } },
          },
        },
        orderBy: [{ internalCode: "asc" }, { id: "asc" }],
      });

      return equipment.map((item) => {
        const purchase = item.equipmentTransactions.find(
          (t) => t.type === EquipmentTransactionType.PURCHASE,
        );
        const sale = item.equipmentTransactions.find(
          (t) => t.type === EquipmentTransactionType.SALE,
        );
        return {
          id: item.id,
          internalCode: item.internalCode ?? "",
          category: item.category?.name ?? "",
          name: item.name ?? "",
          type: item.type?.name ?? "",
          year: item.year ?? null,
          brand: item.model?.brand?.name ?? "",
          model: item.model?.name ?? "",
          version: item.version?.name ?? "",
          description: item.description ?? "",
          chassis: item.chassis ?? "",
          engine: item.engine ?? "",
          licensePlate: item.licensePlate ?? "",
          observation: item.observation ?? "",
          fuelType: FUEL_LABELS[item.fuelType] ?? item.fuelType,
          owner: item.company?.name ?? "",
          status: STATUS_LABELS[item.status] ?? item.status,
          ...mapTransaction("purchase", purchase),
          ...mapTransaction("sale", sale),
        };
      });
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to retrieve equipment list data: ${(error as Error).message}. Please check database connection and filter parameters.`,
      );
    }
  }
}
