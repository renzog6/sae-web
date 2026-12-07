import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { TreasuryModule } from "../../treasury/treasury.module";
import { PayrollController } from "./payroll.controller";
import { PayrollReceiptsService } from "./payroll-receipts.service";
import { PayrollReportService } from "./payroll-report.service";
import { PayrollService } from "./payroll.service";

@Module({
  imports: [PrismaModule, TreasuryModule],
  controllers: [PayrollController],
  providers: [PayrollService, PayrollReportService, PayrollReceiptsService],
})
export class PayrollModule {}
