-- AlterTable
ALTER TABLE `cash_boxes` ADD COLUMN `createdById` INTEGER NULL;

-- AlterTable
ALTER TABLE `cash_renditions` ADD COLUMN `rejectionReason` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `cash_transfers` ADD COLUMN `reversalOfId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `cash_boxes_createdById_idx` ON `cash_boxes`(`createdById`);

-- CreateIndex
CREATE UNIQUE INDEX `cash_transfers_reversalOfId_key` ON `cash_transfers`(`reversalOfId`);

-- AddForeignKey
ALTER TABLE `cash_boxes` ADD CONSTRAINT `cash_boxes_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transfers` ADD CONSTRAINT `cash_transfers_reversalOfId_fkey` FOREIGN KEY (`reversalOfId`) REFERENCES `cash_transfers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
