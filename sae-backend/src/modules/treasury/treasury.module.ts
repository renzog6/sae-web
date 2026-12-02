import { Module } from "@nestjs/common";
import { TreasuryController } from "./treasury.controller";
import { TreasuryService } from "./treasury.service";
import { CashReceiptPdfService } from "./cash-receipt-pdf.service";

@Module({
  controllers: [TreasuryController],
  providers: [TreasuryService, CashReceiptPdfService],
})
export class TreasuryModule {}
