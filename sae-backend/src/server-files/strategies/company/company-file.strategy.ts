// filepath: sae-backend/src/server-files/strategies/company/company-file.strategy.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { ServerFileType } from "../../dto/server-file-type.enum";
import { StorageStrategy } from "../storage-strategy.interface";

@Injectable()
export class CompanyFileStrategy implements StorageStrategy {
  readonly type = ServerFileType.COMPANY;

  constructor(private readonly prisma: PrismaService) {}

  async getOwnerCompanyId(entityId: number): Promise<number | null> {
    const company = await this.prisma.company.findUnique({
      where: { id: entityId },
      select: { id: true },
    });
    if (!company) {
      throw new NotFoundException(`Empresa ${entityId} no encontrada`);
    }
    return company.id;
  }

  getKeyPrefix(entityId: number): string {
    return `companies/${entityId}`;
  }

  getPrismaRelation(entityId: number) {
    return { companyId: entityId };
  }
}
