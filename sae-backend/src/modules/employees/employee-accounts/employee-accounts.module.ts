import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { EmployeeAccountExcelService } from "./employee-account-excel.service";
import { EmployeeAccountsController } from "./employee-accounts.controller";
import { EmployeeAccountsService } from "./employee-accounts.service";

@Module({
  imports: [PrismaModule],
  controllers: [EmployeeAccountsController],
  providers: [EmployeeAccountsService, EmployeeAccountExcelService],
  exports: [EmployeeAccountsService],
})
export class EmployeeAccountsModule {}
