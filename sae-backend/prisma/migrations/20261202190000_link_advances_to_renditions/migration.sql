-- AlterTable
ALTER TABLE `cash_renditions` ADD COLUMN `advancePaymentOrderId` INTEGER NULL;

-- Drop the one-return-per-rendition restriction to support partial returns.
DROP INDEX `cash_movements_renditionReturnId_key` ON `cash_movements`;

-- CreateIndex
CREATE INDEX `cash_renditions_advancePaymentOrderId_idx` ON `cash_renditions`(`advancePaymentOrderId`);

-- AddForeignKey
ALTER TABLE `cash_renditions` ADD CONSTRAINT `cash_renditions_advancePaymentOrderId_fkey` FOREIGN KEY (`advancePaymentOrderId`) REFERENCES `payment_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
