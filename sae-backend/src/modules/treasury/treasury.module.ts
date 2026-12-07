import { Module } from "@nestjs/common";
import { TreasuryController } from "./treasury.controller";
import { TreasuryService } from "./treasury.service";
import { CashReceiptPdfService } from "./cash-receipt-pdf.service";
import { CashMovementsExcelService } from "./cash-movements-excel.service";

@Module({
  controllers: [TreasuryController],
  providers: [TreasuryService, CashReceiptPdfService, CashMovementsExcelService],
  exports: [TreasuryService],
})
export class TreasuryModule {}
