// filepath: sae-backend/src/server-files/strategies/employee/employee-file.strategy.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { ServerFileType } from "../../dto/server-file-type.enum";
import { StorageStrategy } from "../storage-strategy.interface";

@Injectable()
export class EmployeeFileStrategy implements StorageStrategy {
  readonly type = ServerFileType.EMPLOYEE;

  constructor(private readonly prisma: PrismaService) {}

  async getOwnerCompanyId(entityId: number): Promise<number | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: entityId },
      select: { companyId: true },
    });
    if (!employee) {
      throw new NotFoundException(`Empleado ${entityId} no encontrado`);
    }
    return employee.companyId;
  }

  getKeyPrefix(entityId: number): string {
    return `employees/${entityId}`;
  }

  getPrismaRelation(entityId: number) {
    return { employeeId: entityId };
  }
}
