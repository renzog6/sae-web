// filepath: sae-backend/src/modules/tires/tire-stock.service.ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { isSpareAxleType } from "../equipment/equipment-axles/spare-axle";

export type StockCoverage = "SHORTAGE" | "EXACT" | "COVERED" | "NO_DEMAND";

export interface SizeRow {
  sizeId: number;
  mainCode: string;
  aliases: string[];
  stock: { total: number; new: number; recapped: number };
  underRepair: number;
  inRecap: number;
  mounted: number;
  fleet: {
    positions: number;
    mounted: number;
    free: number;
    sparePositions: number;
    spareFree: number;
  };
  coverage: StockCoverage;
  /** Posiciones libres que el stock no cubre */
  shortage: number;
  models: Array<{ modelId: number; brand: string | null; name: string; inStock: number }>;
  equipmentNeeding: Array<{
    id: number;
    name: string | null;
    licensePlate: string | null;
    free: number;
  }>;
}

/**
 * Stock frente a demanda por medida. La demanda sale de la medida de cada
 * eje (`EquipmentAxle.tireSizeId`) de los equipos activos: posiciones con esa
 * medida y cuáles están libres. Los auxilios se informan aparte.
 */
@Injectable()
export class TireStockService {
  constructor(private prisma: PrismaService) {}

  async summary() {
    const activeTire = { isActive: true, deletedAt: null };
    const [byModelStatus, recappedInStock, models, sizes, positions] =
      await Promise.all([
        this.prisma.tire.groupBy({
          by: ["modelId", "status"],
          where: { ...activeTire, status: { not: "DISCARDED" } },
          _count: { _all: true },
        }),
        this.prisma.tire.groupBy({
          by: ["modelId"],
          where: { ...activeTire, status: "IN_STOCK", recapCount: { gt: 0 } },
          _count: { _all: true },
        }),
        this.prisma.tireModel.findMany({
          select: {
            id: true,
            name: true,
            sizeId: true,
            brand: { select: { name: true } },
          },
        }),
        this.prisma.tireSize.findMany({
          select: {
            id: true,
            mainCode: true,
            aliases: { select: { aliasCode: true } },
          },
        }),
        this.prisma.tirePositionConfig.findMany({
          where: {
            axle: {
              tireSizeId: { not: null },
              equipment: { isActive: true, deletedAt: null, status: "ACTIVE" },
            },
          },
          select: {
            axle: {
              select: {
                tireSizeId: true,
                axleType: true,
                equipment: {
                  select: { id: true, name: true, licensePlate: true },
                },
              },
            },
            assignments: {
              where: { endDate: null },
              select: { id: true },
              take: 1,
            },
          },
        }),
      ]);

    const rows = new Map<number, SizeRow>();
    const sizeById = new Map(sizes.map((s) => [s.id, s]));
    const rowOf = (sizeId: number) => {
      let r = rows.get(sizeId);
      if (!r) {
        const size = sizeById.get(sizeId);
        r = {
          sizeId,
          mainCode: size?.mainCode ?? `#${sizeId}`,
          aliases: size?.aliases.map((a) => a.aliasCode) ?? [],
          stock: { total: 0, new: 0, recapped: 0 },
          underRepair: 0,
          inRecap: 0,
          mounted: 0,
          fleet: { positions: 0, mounted: 0, free: 0, sparePositions: 0, spareFree: 0 },
          coverage: "NO_DEMAND",
          shortage: 0,
          models: [],
          equipmentNeeding: [],
        };
        rows.set(sizeId, r);
      }
      return r;
    };

    // Stock y estado por modelo
    const modelById = new Map(models.map((m) => [m.id, m]));
    const stockByModel = new Map<number, number>();
    for (const g of byModelStatus) {
      const model = modelById.get(g.modelId);
      if (!model) continue;
      const r = rowOf(model.sizeId);
      const n = g._count._all;
      if (g.status === "IN_STOCK") {
        r.stock.total += n;
        stockByModel.set(g.modelId, n);
      } else if (g.status === "UNDER_REPAIR") r.underRepair += n;
      else if (g.status === "RECAP") r.inRecap += n;
      else if (g.status === "IN_USE") r.mounted += n;
    }
    for (const g of recappedInStock) {
      const model = modelById.get(g.modelId);
      if (model) rowOf(model.sizeId).stock.recapped += g._count._all;
    }
    for (const [modelId, inStock] of stockByModel) {
      const model = modelById.get(modelId)!;
      rowOf(model.sizeId).models.push({
        modelId,
        brand: model.brand?.name ?? null,
        name: model.name,
        inStock,
      });
    }

    // Demanda de la flota según la medida de cada eje
    const needing = new Map<number, Map<number, SizeRow["equipmentNeeding"][number]>>();
    for (const p of positions) {
      const r = rowOf(p.axle.tireSizeId!);
      const occupied = p.assignments.length > 0;
      if (isSpareAxleType(p.axle.axleType)) {
        r.fleet.sparePositions++;
        if (!occupied) r.fleet.spareFree++;
        continue;
      }
      r.fleet.positions++;
      if (occupied) {
        r.fleet.mounted++;
        continue;
      }
      r.fleet.free++;
      const eq = p.axle.equipment;
      let bySize = needing.get(r.sizeId);
      if (!bySize) needing.set(r.sizeId, (bySize = new Map()));
      const entry = bySize.get(eq.id) ?? { ...eq, free: 0 };
      entry.free++;
      bySize.set(eq.id, entry);
    }

    const data = [...rows.values()].map((r) => {
      r.stock.new = r.stock.total - r.stock.recapped;
      r.models.sort((a, b) => b.inStock - a.inStock);
      r.equipmentNeeding = [...(needing.get(r.sizeId)?.values() ?? [])].sort(
        (a, b) => b.free - a.free || (a.name ?? "").localeCompare(b.name ?? "")
      );
      r.shortage = Math.max(0, r.fleet.free - r.stock.total);
      r.coverage =
        r.fleet.positions === 0
          ? "NO_DEMAND"
          : r.shortage > 0
            ? "SHORTAGE"
            : r.stock.total === r.fleet.free
              ? "EXACT"
              : "COVERED";
      return r;
    });

    // Primero los faltantes más grandes, después por stock
    const rank: Record<StockCoverage, number> = {
      SHORTAGE: 0,
      EXACT: 1,
      COVERED: 2,
      NO_DEMAND: 3,
    };
    data.sort(
      (a, b) =>
        rank[a.coverage] - rank[b.coverage] ||
        b.shortage - a.shortage ||
        b.stock.total - a.stock.total ||
        a.mainCode.localeCompare(b.mainCode, "es", { numeric: true })
    );

    const totals = data.reduce(
      (acc, r) => {
        acc.inStock += r.stock.total;
        acc.inStockNew += r.stock.new;
        acc.inStockRecapped += r.stock.recapped;
        acc.underRepair += r.underRepair;
        acc.inRecap += r.inRecap;
        acc.mounted += r.mounted;
        acc.freePositions += r.fleet.free;
        acc.spareFree += r.fleet.spareFree;
        if (r.coverage === "SHORTAGE") acc.sizesWithShortage++;
        acc.shortage += r.shortage;
        return acc;
      },
      {
        inStock: 0,
        inStockNew: 0,
        inStockRecapped: 0,
        underRepair: 0,
        inRecap: 0,
        mounted: 0,
        freePositions: 0,
        spareFree: 0,
        sizesWithShortage: 0,
        shortage: 0,
      }
    );

    return { data, totals };
  }
}
