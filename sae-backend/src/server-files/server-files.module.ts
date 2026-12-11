// filepath: sae-backend/src/server-files/server-files.module.ts
import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { ServerFilesController } from "./controllers/server-files.controller";
import { StorageFactory } from "./factory/storage.factory";
import { ServerFilesService } from "./services/server-files.service";
import { LocalStorageDriver } from "./storage/local-storage.driver";
import { STORAGE_DRIVER } from "./storage/storage-driver";
import { CompanyFileStrategy } from "./strategies/company/company-file.strategy";
import { EmployeeFileStrategy } from "./strategies/employee/employee-file.strategy";
import { EquipmentFileStrategy } from "./strategies/equipment/equipment-file.strategy";

@Module({
  imports: [PrismaModule],
  controllers: [ServerFilesController],
  providers: [
    ServerFilesService,
    StorageFactory,
    EmployeeFileStrategy,
    CompanyFileStrategy,
    EquipmentFileStrategy,
    { provide: STORAGE_DRIVER, useClass: LocalStorageDriver },
  ],
  exports: [ServerFilesService],
})
export class ServerFilesModule {}
