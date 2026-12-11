// filepath: sae-backend/src/server-files/factory/storage.factory.ts
import { BadRequestException, Injectable } from "@nestjs/common";
import { ServerFileType } from "../dto/server-file-type.enum";
import { CompanyFileStrategy } from "../strategies/company/company-file.strategy";
import { EmployeeFileStrategy } from "../strategies/employee/employee-file.strategy";
import { EquipmentFileStrategy } from "../strategies/equipment/equipment-file.strategy";
import { StorageStrategy } from "../strategies/storage-strategy.interface";

@Injectable()
export class StorageFactory {
  private readonly strategies: Map<ServerFileType, StorageStrategy>;

  constructor(
    employeeFileStrategy: EmployeeFileStrategy,
    companyFileStrategy: CompanyFileStrategy,
    equipmentFileStrategy: EquipmentFileStrategy,
  ) {
    this.strategies = new Map<ServerFileType, StorageStrategy>(
      [employeeFileStrategy, companyFileStrategy, equipmentFileStrategy].map(
        (strategy) => [strategy.type, strategy],
      ),
    );
  }

  getStrategy(type: ServerFileType): StorageStrategy {
    const strategy = this.strategies.get(type);
    if (!strategy) {
      throw new BadRequestException(`Tipo de entidad no soportado: ${type}`);
    }
    return strategy;
  }
}
