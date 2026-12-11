// filepath: sae-backend/src/server-files/strategies/equipment/equipment-file.strategy.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { ServerFileType } from "../../dto/server-file-type.enum";
import { StorageStrategy } from "../storage-strategy.interface";

@Injectable()
export class EquipmentFileStrategy implements StorageStrategy {
  readonly type = ServerFileType.EQUIPMENT;

  constructor(private readonly prisma: PrismaService) {}

  async getOwnerCompanyId(entityId: number): Promise<number | null> {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id: entityId },
      select: { companyId: true, deletedAt: true },
    });
    if (!equipment || equipment.deletedAt != null) {
      throw new NotFoundException(`Equipo ${entityId} no encontrado`);
    }
    return equipment.companyId;
  }

  getKeyPrefix(entityId: number): string {
    return `equipments/${entityId}`;
  }

  getPrismaRelation(entityId: number) {
    return { equipmentId: entityId };
  }
}
