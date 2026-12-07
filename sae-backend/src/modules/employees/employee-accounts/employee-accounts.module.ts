import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { EmployeeAccountExcelService } from "./employee-account-excel.service";
import { EmployeeAccountsController } from "./employee-accounts.controller";
import { EmployeeAccountsService } from "./employee-accounts.service";
import { EmployeeBalancesController } from "./employee-balances.controller";
import { EmployeeBalancesExcelService } from "./employee-balances-excel.service";
import { EmployeeBalancesService } from "./employee-balances.service";

@Module({
  imports: [PrismaModule],
  controllers: [EmployeeAccountsController, EmployeeBalancesController],
  providers: [
    EmployeeAccountsService,
    EmployeeAccountExcelService,
    EmployeeBalancesService,
    EmployeeBalancesExcelService,
  ],
  exports: [EmployeeAccountsService],
})
export class EmployeeAccountsModule {}
